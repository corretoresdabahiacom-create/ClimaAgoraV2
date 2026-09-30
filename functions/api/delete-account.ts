// POST /api/delete-account — a própria pessoa exclui a sua conta (LGPD,
// direito de eliminação). Antes só dava para pedir por e-mail.
//
// - Quem chama já passou pelo porteiro (_middleware.ts): o ID token foi
//   conferido e está em context.data.user.
// - Exige login RECENTE (senha ou Google digitados há no máximo 5 min):
//   um celular esquecido desbloqueado não basta para apagar a conta.
// - Conta de administrador não se exclui por aqui (evita ficar sem admin
//   por engano); isso se faz no console do Firebase.
// - Ordem: primeiro o documento (dados pessoais), depois o login. Se a
//   segunda parte falhar, a pessoa continua logada e pode tentar de novo.

import { getGoogleAccessToken, getProjectId } from "../_shared/googleAuth";
import { writeAdminLog } from "../_shared/adminLog";
import type { VerifiedUser } from "../_shared/firebaseIdToken";

interface Env {
  FIREBASE_SERVICE_ACCOUNT_JSON: string;
}

const RECENT_LOGIN_SECONDS = 5 * 60;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const user = (context.data as { user?: VerifiedUser })?.user;
  if (!user?.uid) return json(401, { error: "Sessão expirada. Entre de novo no app." });
  if (!context.env.FIREBASE_SERVICE_ACCOUNT_JSON) return json(500, { error: "Configuração do servidor incompleta." });

  const now = Math.floor(Date.now() / 1000);
  if (!user.authTime || now - user.authTime > RECENT_LOGIN_SECONDS) {
    return json(401, { error: "Por segurança, confirme sua senha (ou sua conta Google) antes de excluir.", code: "reauth" });
  }

  const projectId = getProjectId(context.env.FIREBASE_SERVICE_ACCOUNT_JSON);
  const accessToken = await getGoogleAccessToken(context.env.FIREBASE_SERVICE_ACCOUNT_JSON, [
    "https://www.googleapis.com/auth/identitytoolkit",
    "https://www.googleapis.com/auth/datastore",
  ]);
  const docUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${user.uid}`;

  // Admin não se exclui pelo app.
  try {
    const res = await fetch(`${docUrl}?mask.fieldPaths=role`, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (res.ok) {
      const data: any = await res.json();
      if (data?.fields?.role?.stringValue === "admin") {
        return json(403, { error: "Conta de administrador não pode ser excluída pelo app. Use o console do Firebase." });
      }
    } else if (res.status !== 404) {
      return json(502, { error: "Não foi possível excluir agora. Tente de novo em instantes." });
    }
  } catch {
    return json(502, { error: "Não foi possível excluir agora. Tente de novo em instantes." });
  }

  // 1. Dados da conta (favoritos, preferências, tokens de push...).
  const delDoc = await fetch(docUrl, { method: "DELETE", headers: { Authorization: `Bearer ${accessToken}` } }).catch(() => null);
  if (!delDoc || (!delDoc.ok && delDoc.status !== 404)) {
    return json(502, { error: "Não foi possível excluir agora. Tente de novo em instantes." });
  }

  // 2. O login em si (e-mail/senha ou Google).
  const delAuth = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${projectId}/accounts:delete`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ localId: user.uid }),
  }).catch(() => null);
  if (!delAuth || !delAuth.ok) {
    return json(502, { error: "Seus dados foram apagados, mas o login ainda não. Tente de novo em instantes.", code: "partial" });
  }

  // Registro para a administração, sem e-mail nem outro dado pessoal.
  context.waitUntil(
    writeAdminLog(accessToken, projectId, {
      actorUid: user.uid,
      actorEmail: null,
      action: "conta-excluida-pelo-titular",
      targetUids: [user.uid],
      detail: "Conta excluída pelo próprio titular no app.",
    }),
  );

  return json(200, { ok: true });
};
