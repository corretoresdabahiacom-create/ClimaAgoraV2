// Envio de push pelo FCM (API HTTP v1) e limpeza de tokens mortos —
// compartilhado pelo verificador de alertas, pelo envio do admin e pelo
// aviso de fonte fora do ar.
//
// O envio devolve TRÊS estados, não só "deu certo ou não":
//   "ok"      entregue ao FCM;
//   "invalid" o token não existe mais (app desinstalado, permissão
//             revogada, navegador limpo) — deve ser apagado do usuário;
//   "error"   falha passageira (rede, 429, 5xx, permissão do servidor) —
//             tentar de novo na próxima rodada.
// Antes tudo virava "false", e o verificador marcava o alerta como já
// avisado mesmo quando nenhum push tinha saído.

export type FcmResult = "ok" | "invalid" | "error";

const UID_RE = /^[A-Za-z0-9_-]{1,128}$/;

export async function sendFcm(
  accessToken: string,
  projectId: string,
  token: string,
  title: string,
  body: string,
  link = "/",
): Promise<FcmResult> {
  let res: Response;
  try {
    res = await fetch(`https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: {
          token,
          notification: { title, body },
          webpush: {
            notification: { icon: "/icon-192.png", badge: "/icon-192.png" },
            fcm_options: { link },
          },
        },
      }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    return "error";
  }
  if (res.ok) return "ok";
  return classifyFcmError(res.status, await res.json().catch(() => null));
}

// Regras da documentação do FCM v1: 404/UNREGISTERED = token morto;
// 400/INVALID_ARGUMENT só quando a mensagem fala do token (o mesmo código
// também aparece para erro no conteúdo, e aí o token está bom);
// 403/SENDER_ID_MISMATCH = token de outro projeto.
export function classifyFcmError(status: number, payload: any): FcmResult {
  const err = payload?.error ?? {};
  const codes: string[] = Array.isArray(err.details)
    ? err.details.map((d: any) => d?.errorCode).filter(Boolean)
    : [];
  const message = String(err.message ?? "");
  if (status === 404 || codes.includes("UNREGISTERED")) return "invalid";
  if (codes.includes("SENDER_ID_MISMATCH")) return "invalid";
  if (status === 400 && /registration token/i.test(message)) return "invalid";
  return "error";
}

// Tira os tokens mortos do documento do usuário sem mexer nos outros
// campos nem apagar um token novo salvo ao mesmo tempo (removeAllFromArray
// é atômico). Só age se o documento existir.
export async function removeFcmTokens(
  accessToken: string,
  projectId: string,
  uid: string,
  tokens: string[],
): Promise<boolean> {
  if (tokens.length === 0 || !UID_RE.test(uid)) return false;
  const docName = `projects/${projectId}/databases/(default)/documents/users/${uid}`;
  try {
    const res = await fetch(
      `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents:commit`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          writes: [
            {
              transform: {
                document: docName,
                fieldTransforms: [
                  {
                    fieldPath: "fcmTokens",
                    removeAllFromArray: { values: tokens.map((t) => ({ stringValue: t })) },
                  },
                ],
              },
              currentDocument: { exists: true },
            },
          ],
        }),
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}
