// POST /api/admin-send-notification
// Body: { idToken: string, targetUids: string[], title: string, body: string }
//
// Envio manual e imediato de notificação push para usuários específicos
// selecionados pelo admin — diferente de check-and-notify-alerts.ts (que
// roda sozinho a cada 30 min só para alertas reais do INMET), esta rota é
// disparada sob demanda, para qualquer mensagem que o admin queira mandar.

import { getGoogleAccessToken, getProjectId } from "../_shared/googleAuth";
import { removeFcmTokens, sendFcm } from "../_shared/fcm";
import { writeAdminLog } from "../_shared/adminLog";

const UID_RE = /^[A-Za-z0-9_-]{1,128}$/;
// O plano grátis da Cloudflare permite 50 chamadas externas por
// requisição; por isso o painel manda os destinatários em lotes de até 20
// e esta rota recusa lotes maiores que 25.
const MAX_TARGETS = 25;
const MAX_TITLE = 60;
const MAX_BODY = 300;
const PARALLEL_SENDS = 10;

interface Env {
  FIREBASE_SERVICE_ACCOUNT_JSON: string;
  SUBREQUEST_BUDGET?: string;
}

async function verifyIdToken(accessToken: string, idToken: string): Promise<{ uid: string; email: string | null } | null> {
  try {
    const res = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    });
    if (!res.ok) return null;
    const data: any = await res.json();
    const u = data?.users?.[0];
    return u?.localId ? { uid: u.localId, email: u.email ?? null } : null;
  } catch {
    return null;
  }
}

async function getUserRoleAndTokens(
  accessToken: string,
  projectId: string,
  uid: string,
): Promise<{ role: string | null; tokens: string[] }> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${uid}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!res.ok) return { role: null, tokens: [] };
    const data: any = await res.json();
    const role = data?.fields?.role?.stringValue ?? null;
    const tokenValues = data?.fields?.fcmTokens?.arrayValue?.values ?? [];
    const tokens = tokenValues.map((v: any) => v.stringValue).filter(Boolean);
    return { role, tokens };
  } catch {
    return { role: null, tokens: [] };
  }
}

async function getTokensBatch(accessToken: string, projectId: string, uids: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  const base = `projects/${projectId}/databases/(default)/documents`;
  try {
    const res = await fetch(`https://firestore.googleapis.com/v1/${base}:batchGet`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ documents: uids.map((u) => `${base}/users/${u}`), mask: { fieldPaths: ["fcmTokens"] } }),
    });
    if (!res.ok) return out;
    const rows: any[] = await res.json();
    for (const row of rows) {
      const doc = row?.found;
      if (!doc?.name) continue;
      const values = doc.fields?.fcmTokens?.arrayValue?.values ?? [];
      out.set(String(doc.name).split("/").pop()!, values.map((v: any) => v.stringValue).filter(Boolean));
    }
  } catch {
    // sem leitura -> ninguém recebe; o painel mostra "0 entregue(s)"
  }
  return out;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  if (!context.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    return new Response(JSON.stringify({ error: "Configuração do servidor incompleta." }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  let requestBody: any;
  try {
    requestBody = await context.request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Corpo da requisição inválido." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { idToken, targetUids, title, body } = requestBody || {};
  const cleanTitle = typeof title === "string" ? title.trim() : "";
  const cleanBody = typeof body === "string" ? body.trim() : "";
  const uids: string[] = Array.isArray(targetUids)
    ? [...new Set(targetUids.filter((u: unknown): u is string => typeof u === "string" && UID_RE.test(u)))]
    : [];
  if (typeof idToken !== "string" || uids.length === 0 || !cleanTitle || !cleanBody) {
    return new Response(
      JSON.stringify({ error: "idToken, targetUids, title e body são obrigatórios." }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  }
  if (uids.length > MAX_TARGETS || cleanTitle.length > MAX_TITLE || cleanBody.length > MAX_BODY) {
    return new Response(
      JSON.stringify({
        error: `Limites: até ${MAX_TARGETS} destinatários, título com até ${MAX_TITLE} e texto com até ${MAX_BODY} caracteres.`,
      }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  }

  const projectId = getProjectId(context.env.FIREBASE_SERVICE_ACCOUNT_JSON);
  const accessToken = await getGoogleAccessToken(context.env.FIREBASE_SERVICE_ACCOUNT_JSON, [
    "https://www.googleapis.com/auth/identitytoolkit",
    "https://www.googleapis.com/auth/datastore",
    "https://www.googleapis.com/auth/firebase.messaging",
  ]);

  const caller = await verifyIdToken(accessToken, idToken);
  if (!caller) {
    return new Response(JSON.stringify({ error: "Sessão inválida ou expirada." }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const callerInfo = await getUserRoleAndTokens(accessToken, projectId, caller.uid);
  if (callerInfo.role !== "admin") {
    return new Response(JSON.stringify({ error: "Apenas administradores podem enviar notificações." }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  let sent = 0;
  let failed = 0;
  let tokensRemoved = 0;
  let usersWithoutToken = 0;

  // Tokens de todos os destinatários do lote numa única leitura (batchGet).
  const tokensByUid = await getTokensBatch(accessToken, projectId, uids);

  // Orçamento de chamadas externas desta requisição (50 no plano grátis):
  // já usamos ~5; o que não couber volta como "notSent" para o painel
  // mandar de novo. O corte é sempre por PESSOA (todos os aparelhos dela
  // ou nenhum), para ninguém receber a mesma mensagem duas vezes quando o
  // painel reenviar.
  const budget = Math.max(1, (Number(context.env.SUBREQUEST_BUDGET) || 45) - 6);
  const toSend: { uid: string; token: string }[] = [];
  const notSentUids: string[] = [];
  for (const uid of uids) {
    const tokens = tokensByUid.get(uid) ?? [];
    if (tokens.length === 0) {
      usersWithoutToken++;
      continue;
    }
    const fits = toSend.length + tokens.length <= budget;
    if (!fits && (toSend.length > 0 || notSentUids.length > 0)) {
      notSentUids.push(uid);
      continue;
    }
    // Cabe (ou é o primeiro e sozinho já passa do orçamento: vai o que der).
    for (const token of tokens.slice(0, budget - toSend.length)) toSend.push({ uid, token });
  }

  const deadByUid = new Map<string, string[]>();
  for (let i = 0; i < toSend.length; i += PARALLEL_SENDS) {
    const chunk = toSend.slice(i, i + PARALLEL_SENDS);
    const results = await Promise.all(chunk.map((j) => sendFcm(accessToken, projectId, j.token, cleanTitle, cleanBody)));
    results.forEach((r, k) => {
      if (r === "ok") sent++;
      else if (r === "error") failed++;
      else {
        const list = deadByUid.get(chunk[k].uid) ?? [];
        list.push(chunk[k].token);
        deadByUid.set(chunk[k].uid, list);
      }
    });
  }
  // Limpeza de tokens mortos: no máximo 3 por requisição (o resto fica
  // para o verificador de alertas, que também limpa).
  for (const [uid, dead] of [...deadByUid].slice(0, 3)) {
    if (await removeFcmTokens(accessToken, projectId, uid, dead)) tokensRemoved += dead.length;
  }

  context.waitUntil(
    writeAdminLog(accessToken, projectId, {
      actorUid: caller.uid,
      actorEmail: caller.email,
      action: "push",
      targetUids: uids,
      detail: `"${cleanTitle}: ${cleanBody}" — ${uids.length} destinatário(s), ${sent} entregue(s)`,
    }),
  );

  return new Response(
    JSON.stringify({ ok: true, sent, failed, tokensRemoved, usersWithoutToken, totalTargeted: uids.length, notSentUids }),
    { headers: { "Content-Type": "application/json" } },
  );
};
