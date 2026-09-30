import { sendEmailVerification, type User } from "./firebase";

// Toda conta de e-mail e senha confirma o e-mail uma vez antes de usar o
// app (quem entra com Google já vem confirmado). O servidor também exige
// isso nas rotas /api (functions/api/_middleware.ts).
export function needsEmailVerification(user: User | null): boolean {
  if (!user || user.emailVerified) return false;
  const providers = user.providerData.map((p) => p.providerId);
  return providers.includes("password") && !providers.includes("google.com");
}

const SENT_KEY = (uid: string) => `climaagora:link-confirmacao:${uid}`;

export function verificationAlreadySent(uid: string): boolean {
  try {
    return sessionStorage.getItem(SENT_KEY(uid)) === "1";
  } catch {
    return false;
  }
}

// Envia o link de confirmação. Tenta voltar para o app depois do clique;
// se o endereço do app não estiver liberado no Firebase, envia sem isso.
export async function sendVerificationEmail(user: User): Promise<void> {
  try {
    await sendEmailVerification(user, { url: `${window.location.origin}/` });
  } catch (err: any) {
    if (err?.code !== "auth/unauthorized-continue-uri" && err?.code !== "auth/invalid-continue-uri") throw err;
    await sendEmailVerification(user);
  }
  try {
    sessionStorage.setItem(SENT_KEY(user.uid), "1");
  } catch {
    // sem armazenamento: a tela só não sabe que já enviou
  }
}
