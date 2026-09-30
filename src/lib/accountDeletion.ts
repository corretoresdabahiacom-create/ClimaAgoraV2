// Exclusão da própria conta (Minha conta → Excluir minha conta).
//
// Enquanto o servidor apaga o documento e o login, o ouvinte do documento
// (useAuth) veria o documento sumir e mostraria os Termos por um instante;
// esta marca diz a ele para ignorar esse momento.

import { apiFetch } from "./api";
import { auth, getIdToken, signOut } from "./firebase";

let deleting = false;
export const isDeletingAccount = () => deleting;

const DELETED_FLAG = "climaagora:conta-excluida";

// Lê sem apagar (a tela de entrada pode montar duas vezes); quem mostra o
// aviso apaga a marca depois (clearDeletedNotice).
// "done" = tudo apagado; "partial" = dados apagados, login ainda não.
export function deletedNotice(): "done" | "partial" | null {
  try {
    const v = sessionStorage.getItem(DELETED_FLAG);
    return v === "1" ? "done" : v === "partial" ? "partial" : null;
  } catch {
    return null;
  }
}

function markNotice(value: "1" | "partial") {
  try {
    sessionStorage.setItem(DELETED_FLAG, value);
  } catch {
    // sem armazenamento: só não mostra o aviso na tela de login
  }
}

export function clearDeletedNotice(): void {
  try {
    sessionStorage.removeItem(DELETED_FLAG);
  } catch {
    // nada a fazer
  }
}

// Chame logo depois de confirmar a senha / a conta Google (login recente).
export async function deleteMyAccount(): Promise<{ ok: true } | { ok: false; error: string; reauth?: boolean }> {
  const user = auth.currentUser;
  if (!user) return { ok: false, error: "Sessão expirada. Entre de novo no app." };
  deleting = true;
  try {
    // Token novo, com a hora do login que acabou de ser confirmado.
    await getIdToken(user, true);
    const res = await apiFetch("/api/delete-account", { method: "POST" });
    const body = await res.json().catch(() => ({}));
    if (body.code === "partial") {
      // Os dados já foram apagados: a tela atual ficou sem documento. Sai
      // da conta; ao entrar de novo, a pessoa repete a exclusão do login.
      markNotice("partial");
      await signOut().catch(() => {});
      deleting = false;
      return { ok: false, error: body.error };
    }
    if (!res.ok || !body.ok) {
      deleting = false;
      return { ok: false, error: body.error || "Não foi possível excluir agora.", reauth: body.code === "reauth" };
    }
    markNotice("1");
    await signOut().catch(() => {});
    deleting = false;
    return { ok: true };
  } catch {
    deleting = false;
    return { ok: false, error: "Sem conexão. Tente de novo." };
  }
}
