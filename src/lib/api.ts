// Chamadas às rotas /api do próprio app, sempre com o ID token do
// Firebase no cabeçalho — o servidor só atende quem está logado
// (functions/api/_middleware.ts). getIdToken() devolve o token guardado e
// só renova quando ele está perto de vencer.

import { auth, getIdToken } from "./firebase";

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const user = auth.currentUser;
  if (user) {
    try {
      headers.set("Authorization", `Bearer ${await getIdToken(user)}`);
    } catch {
      // Sem rede para renovar o token: a rota responde 401 e a tela trata.
    }
  }
  const res = await fetch(input, { ...init, headers });
  // Token recusado (ex.: expirou durante o uso): renova uma vez e repete.
  if (res.status === 401 && user) {
    try {
      headers.set("Authorization", `Bearer ${await getIdToken(user, true)}`);
      return await fetch(input, { ...init, headers });
    } catch {
      return res;
    }
  }
  return res;
}
