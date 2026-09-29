// Registro das ações feitas pelo painel admin que não passam pelo
// servidor (suspender/reativar, anúncios, avisos no app). As regras do
// banco só aceitam a entrada com o uid e o e-mail de quem está logado e a
// hora do servidor — e ninguém edita nem apaga depois.

import { auth, db, doc, setDoc, serverTimestamp } from "./firebase";

export function logAdminAction(action: string, targetUids: string[] = [], detail = ""): void {
  const user = auth.currentUser;
  if (!user) return;
  const entry: Record<string, unknown> = {
    at: serverTimestamp(),
    actorUid: user.uid,
    actorEmail: user.email ?? null,
    action: action.slice(0, 40),
  };
  if (targetUids.length) entry.targetUids = targetUids.slice(0, 50);
  if (detail) entry.detail = detail.slice(0, 300);
  setDoc(doc(db, "adminLog", crypto.randomUUID()), entry).catch(() => {
    // O registro nunca pode travar a ação do admin.
  });
}
