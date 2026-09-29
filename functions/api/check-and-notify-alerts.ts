// GET /api/check-and-notify-alerts?secret=XXXX
//
// Roda periodicamente (disparado por um GitHub Action agendado, não
// pelo usuário) e:
// 1. Lista usuários com pelo menos um token de notificação salvo
// 2. Para cada cidade favorita deles, busca alertas REAIS do INMET
// 3. Compara com os alertas já notificados antes (seenAlertIds)
// 4. Envia notificação push de verdade (FCM) só para os alertas
//    genuinamente NOVOS — nunca reenvia o mesmo alerta duas vezes
//
// Protegida por um segredo (CRON_SECRET) para que só o agendador
// autorizado consiga disparar essa verificação, não qualquer visitante.

import { getGoogleAccessToken, getProjectId } from "../_shared/googleAuth";
import { listUsersWithPushTokens, updateSeenAlertIds } from "../_shared/firestoreRest";
import { fetchInmetAlertsForCoords } from "../_shared/inmetAlerts";
import { removeFcmTokens, sendFcm } from "../_shared/fcm";

interface Env {
  FIREBASE_SERVICE_ACCOUNT_JSON: string;
  CRON_SECRET: string;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  const secret = url.searchParams.get("secret");

  if (!context.env.CRON_SECRET || secret !== context.env.CRON_SECRET) {
    return new Response(JSON.stringify({ error: "Não autorizado." }), { status: 401 });
  }

  if (!context.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    return new Response(
      JSON.stringify({ error: "FIREBASE_SERVICE_ACCOUNT_JSON não configurada." }),
      { status: 500 },
    );
  }

  const projectId = getProjectId(context.env.FIREBASE_SERVICE_ACCOUNT_JSON);
  const accessToken = await getGoogleAccessToken(context.env.FIREBASE_SERVICE_ACCOUNT_JSON, [
    "https://www.googleapis.com/auth/datastore",
    "https://www.googleapis.com/auth/firebase.messaging",
  ]);

  const users = await listUsersWithPushTokens(accessToken, projectId);

  let notificationsSent = 0;
  let usersChecked = 0;
  let deliveryFailures = 0;
  let tokensRemoved = 0;

  for (const user of users) {
    if (!user.favoriteCities || user.favoriteCities.length === 0) continue;
    usersChecked++;

    const seen = new Set(user.seenAlertIds || []);
    let changed = false;
    // Tokens ainda vivos deste usuário; os que o FCM disser que não
    // existem mais saem da lista (e do banco, no fim).
    let liveTokens = [...user.fcmTokens];
    const deadTokens = new Set<string>();

    for (const city of user.favoriteCities) {
      const alerts = await fetchInmetAlertsForCoords(city.lat, city.lon);
      for (const alert of alerts) {
        const alertKey = `${city.id}:${alert.id}`;
        if (seen.has(alertKey)) continue;

        const title = `Alerta do INMET: ${alert.event}`;
        const body = `${city.name}, ${city.state} — ${alert.description.slice(0, 120)}`;

        let delivered = false;
        let transientFailure = false;
        for (const token of liveTokens) {
          const result = await sendFcm(accessToken, projectId, token, title, body);
          if (result === "ok") {
            delivered = true;
            notificationsSent++;
          } else if (result === "invalid") {
            deadTokens.add(token);
          } else {
            transientFailure = true;
          }
        }
        liveTokens = liveTokens.filter((t) => !deadTokens.has(t));

        // Só marca como "já avisado" se o push saiu para algum aparelho,
        // ou se não sobrou aparelho válido para receber. Falha passageira
        // (rede, permissão, limite) deixa o alerta para a próxima rodada.
        if (delivered || !transientFailure) {
          seen.add(alertKey);
          changed = true;
        } else {
          deliveryFailures++;
        }
      }
    }

    if (deadTokens.size > 0) {
      const removed = await removeFcmTokens(accessToken, projectId, user.uid, [...deadTokens]);
      if (removed) tokensRemoved += deadTokens.size;
    }
    if (changed) {
      await updateSeenAlertIds(accessToken, projectId, user.uid, Array.from(seen));
    }
  }

  return new Response(
    JSON.stringify({ ok: true, usersChecked, notificationsSent, deliveryFailures, tokensRemoved }),
    { headers: { "Content-Type": "application/json" } },
  );
};
