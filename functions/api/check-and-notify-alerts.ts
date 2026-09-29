// POST /api/check-and-notify-alerts
// Cabeçalho: Authorization: Bearer <CRON_SECRET>
//
// Roda de 30 em 30 minutos (GitHub Actions, .github/workflows/check-alerts.yml)
// e envia push dos alertas oficiais NOVOS do INMET para as cidades
// favoritas de quem ativou as notificações.
//
// Como funciona, e por que assim:
// 1. Uma única chamada à API oficial do INMET traz todos os avisos do
//    Brasil (antes: 3 chamadas por cidade favorita, e o limite do plano
//    grátis da Cloudflare — 50 subrequisições por execução — estourava com
//    ~15 favoritas somadas).
// 2. Só usuários com push ligado são lidos, e só os campos necessários.
// 3. O código IBGE de cada favorito fica salvo nele; favoritos antigos sem
//    o código são completados aos poucos (poucas consultas por rodada).
// 4. O alerta só é marcado como "avisado" depois que o push sai para
//    algum aparelho; tokens mortos são removidos.
// 5. Um orçamento de subrequisições impede estourar o limite: o que não
//    couber numa rodada fica para a seguinte (e a ordem dos usuários gira
//    a cada rodada, para ninguém ficar sempre por último).
// 6. O segredo vai no cabeçalho (antes ia na URL, que fica em logs) e é
//    comparado em tempo constante.

import { getGoogleAccessToken, getProjectId } from "../_shared/googleAuth";
import {
  listUsersWithPushTokens,
  saveFavoritesIfUnchanged,
  saveSeenAndRemoveTokens,
  type FirestoreFavorite,
} from "../_shared/firestoreRest";
import { alertsForGeocode, getOfficialAlerts, type NormalizedAlert } from "../_shared/inmetAlerts";
import { locate } from "../_shared/location";
import { sendFcm } from "../_shared/fcm";
import { secretMatches } from "../_shared/secret";

interface Env {
  FIREBASE_SERVICE_ACCOUNT_JSON: string;
  CRON_SECRET: string;
  SUBREQUEST_BUDGET?: string; // padrão 45 (plano grátis: 50 por execução)
  FIRESTORE_EMULATOR_BASE?: string; // só para testes locais
}

const MAX_SEEN = 200;
const MAX_LOOKUPS_PER_RUN = 8;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

class Budget {
  constructor(public left: number) {}
  take(n = 1): boolean {
    if (this.left < n) return false;
    this.left -= n;
    return true;
  }
}

function formatStart(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export const onRequestGet: PagesFunction<Env> = async () =>
  json({ error: "Use POST com o cabeçalho Authorization: Bearer <segredo>." }, 405);

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const auth = context.request.headers.get("Authorization") || "";
  const given = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!(await secretMatches(given, context.env.CRON_SECRET || ""))) {
    return json({ error: "Não autorizado." }, 401);
  }
  if (!context.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    return json({ error: "FIREBASE_SERVICE_ACCOUNT_JSON não configurada." }, 500);
  }

  const budget = new Budget(Number(context.env.SUBREQUEST_BUDGET) || 45);
  const base = context.env.FIRESTORE_EMULATOR_BASE;
  const projectId = getProjectId(context.env.FIREBASE_SERVICE_ACCOUNT_JSON);

  budget.take(); // token do Google (pode vir do cache, mas conta por segurança)
  const accessToken = await getGoogleAccessToken(context.env.FIREBASE_SERVICE_ACCOUNT_JSON, [
    "https://www.googleapis.com/auth/datastore",
    "https://www.googleapis.com/auth/firebase.messaging",
  ]);

  budget.take();
  const all: NormalizedAlert[] | null = await getOfficialAlerts();
  if (!all) {
    // Sem a lista oficial não dá para saber o que é novo: não envia nada
    // e não marca nada — a próxima rodada tenta de novo.
    return json({ ok: false, error: "API de avisos do INMET indisponível." }, 503);
  }
  const activeIds = new Set(all.map((a) => a.id));

  const users = await listUsersWithPushTokens(accessToken, projectId, { base, onRequest: () => budget.take() });

  // Gira a ordem a cada rodada de 30 min.
  const offset = users.length ? Math.floor(Date.now() / 1_800_000) % users.length : 0;
  const ordered = [...users.slice(offset), ...users.slice(0, offset)];

  const stats = {
    usersWithPush: users.length,
    usersChecked: 0,
    notificationsSent: 0,
    deliveryFailures: 0,
    tokensRemoved: 0,
    favoritesCompleted: 0,
    partial: false,
  };
  let lookups = 0;

  for (const user of ordered) {
    if (user.suspended || user.blocked) continue;
    if (!user.favoriteCities.length) continue;
    if (budget.left < 3) {
      stats.partial = true;
      break;
    }
    stats.usersChecked++;

    // 1. Código IBGE de cada favorito (salvo, ou descoberto agora).
    let favoritesChanged = false;
    const favorites: FirestoreFavorite[] = user.favoriteCities.map((f) => ({ ...f }));
    for (const fav of favorites) {
      if (fav.ibgeCode && /^\d{7}$/.test(fav.ibgeCode)) continue;
      if (lookups >= MAX_LOOKUPS_PER_RUN || !budget.take(2)) continue;
      lookups++;
      const loc = await locate(fav.lat, fav.lon);
      if (loc?.ibgeCode) {
        fav.ibgeCode = loc.ibgeCode;
        favoritesChanged = true;
      }
    }

    // 2. Alertas novos por favorito.
    const seen = new Set(user.seenAlertIds);
    let seenChanged = false;
    let liveTokens = [...user.fcmTokens];
    const deadTokens = new Set<string>();

    outer: for (const fav of favorites) {
      if (!fav.ibgeCode) continue;
      for (const alert of alertsForGeocode(all, Number(fav.ibgeCode))) {
        const alertKey = `${fav.id}:${alert.id}`;
        if (seen.has(alertKey)) continue;
        if (liveTokens.length === 0) {
          seen.add(alertKey); // nenhum aparelho válido para receber
          seenChanged = true;
          continue;
        }
        if (budget.left < liveTokens.length + 1) {
          stats.partial = true;
          break outer; // fica para a próxima rodada (não marca)
        }

        const title = `Alerta do INMET: ${alert.event}`;
        const when = alert.future && alert.startsAt ? ` A partir de ${formatStart(alert.startsAt)}.` : "";
        const body = `${fav.name}, ${fav.state} — ${alert.severity}.${when} ${alert.description}`.slice(0, 180);

        let delivered = false;
        let transientFailure = false;
        for (const token of liveTokens) {
          budget.take();
          const result = await sendFcm(accessToken, projectId, token, title, body);
          if (result === "ok") {
            delivered = true;
            stats.notificationsSent++;
          } else if (result === "invalid") {
            deadTokens.add(token);
          } else {
            transientFailure = true;
          }
        }
        liveTokens = liveTokens.filter((t) => !deadTokens.has(t));

        // Só marca como avisado se o push saiu para algum aparelho, ou se
        // não sobrou aparelho válido. Falha passageira = tenta de novo.
        if (delivered || !transientFailure) {
          seen.add(alertKey);
          seenChanged = true;
        } else {
          stats.deliveryFailures++;
        }
      }
    }

    // 3. Grava. Primeiro os favoritos completados (só se o documento não
    //    mudou desde a leitura); depois, num commit atômico, os avisados
    //    (só os de avisos ainda ativos, no máximo 200) e a remoção dos
    //    tokens mortos.
    if (favoritesChanged && user.updateTime && budget.take()) {
      if (await saveFavoritesIfUnchanged(accessToken, projectId, user.uid, favorites, user.updateTime, base)) {
        stats.favoritesCompleted++;
      }
    }
    if (seenChanged || deadTokens.size > 0) {
      const trimmed = seenChanged
        ? [...seen].filter((k) => activeIds.has(k.split(":").pop() || "")).slice(-MAX_SEEN)
        : null;
      if (budget.take()) {
        const ok = await saveSeenAndRemoveTokens(accessToken, projectId, user.uid, trimmed, [...deadTokens], base);
        if (ok) stats.tokensRemoved += deadTokens.size;
      } else {
        stats.partial = true;
      }
    }
  }

  return json({ ok: true, alertsActive: all.length, ...stats, budgetLeft: budget.left });
};
