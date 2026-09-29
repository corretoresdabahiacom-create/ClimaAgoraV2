// Porteiro de todas as rotas /api/*.
//
// Antes as rotas eram públicas: qualquer pessoa (ou robô) podia usar o
// site como atalho gratuito para o Open-Meteo, o OpenStreetMap, o INMET e
// o NewsData, gastando as cotas do app e arriscando bloqueio. Agora:
// 1. Só quem está logado no app usa as rotas: o ID token do Firebase vai
//    no cabeçalho Authorization e é conferido aqui (assinatura do Google).
// 2. Cada conta tem um limite de consultas por minuto (o app normal usa
//    bem menos); acima disso, resposta 429 por alguns segundos.
//
// Exceção: o verificador de alertas (/api/check-and-notify-alerts), que é
// chamado pelo agendador com o segredo próprio.

import { DEFAULT_PROJECT_ID, verifyFirebaseIdToken } from "../_shared/firebaseIdToken";
import { takeRequest } from "../_shared/rateLimit";

interface Env {
  FIREBASE_PROJECT_ID?: string;
}

const OPEN_PATHS = new Set(["/api/check-and-notify-alerts"]);

function jsonError(status: number, error: string, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra },
  });
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const { pathname } = new URL(context.request.url);
  if (OPEN_PATHS.has(pathname) || context.request.method === "OPTIONS") {
    return context.next();
  }

  const auth = context.request.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const user = token
    ? await verifyFirebaseIdToken(token, context.env.FIREBASE_PROJECT_ID || DEFAULT_PROJECT_ID)
    : null;
  if (!user) {
    return jsonError(401, "Sessão expirada ou ausente. Entre de novo no app.");
  }

  const limit = takeRequest(user.uid);
  if (!limit.ok) {
    return jsonError(429, "Muitas consultas em pouco tempo. Aguarde alguns segundos.", {
      "Retry-After": String(limit.retryAfter),
    });
  }

  context.data = { ...(context.data as object), user };
  return context.next();
};
