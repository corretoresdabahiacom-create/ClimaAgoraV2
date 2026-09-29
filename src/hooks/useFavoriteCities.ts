import { useCallback } from "react";
import { db, doc, setDoc } from "../lib/firebase";
import type { FavoriteCity } from "../types";

// O limite também é conferido pelas regras do banco (firestore.rules):
// mesmo manipulando o app, ninguém grava mais que isso.
const MAX_FAVORITES = 6;

// Favoritos vêm do documento do usuário, que o useAuth já mantém em
// tempo real — sem leitura extra. Ao gravar, o próprio Firestore atualiza
// o documento na hora (antes de confirmar no servidor), então a tela
// responde imediatamente.
export function useFavoriteCities(uid: string | null, userData?: Record<string, any>) {
  const favorites: FavoriteCity[] = Array.isArray(userData?.favoriteCities) ? userData!.favoriteCities : [];
  const loaded = !!userData;

  const addFavorite = useCallback(
    async (city: Omit<FavoriteCity, "id">) => {
      if (!uid) return { ok: false, reason: "not_logged_in" as const };
      if (favorites.length >= MAX_FAVORITES) {
        return { ok: false, reason: "limit_reached" as const };
      }
      // Evita duplicar a mesma cidade (mesma coordenada aproximada).
      const exists = favorites.some(
        (f) => Math.abs(f.lat - city.lat) < 0.01 && Math.abs(f.lon - city.lon) < 0.01,
      );
      if (exists) return { ok: false, reason: "already_saved" as const };

      const newFavorite: FavoriteCity = { ...city, id: crypto.randomUUID() };
      try {
        await setDoc(doc(db, "users", uid), { favoriteCities: [...favorites, newFavorite] }, { merge: true });
        return { ok: true as const };
      } catch {
        return { ok: false, reason: "error" as const };
      }
    },
    [uid, favorites],
  );

  const removeFavorite = useCallback(
    async (id: string) => {
      if (!uid) return;
      try {
        await setDoc(
          doc(db, "users", uid),
          { favoriteCities: favorites.filter((f) => f.id !== id) },
          { merge: true },
        );
      } catch {
        // O documento volta sozinho ao estado do servidor.
      }
    },
    [uid, favorites],
  );

  // Completa o código IBGE de um favorito salvo antes de o app guardar
  // esse código (só grava se faltar — nada de gravação a cada abertura).
  const attachIbgeCode = useCallback(
    async (lat: number, lon: number, ibgeCode: string) => {
      if (!uid || !/^\d{7}$/.test(ibgeCode)) return;
      const needs = favorites.some(
        (f) => !f.ibgeCode && Math.abs(f.lat - lat) < 0.01 && Math.abs(f.lon - lon) < 0.01,
      );
      if (!needs) return;
      const updated = favorites.map((f) =>
        !f.ibgeCode && Math.abs(f.lat - lat) < 0.01 && Math.abs(f.lon - lon) < 0.01 ? { ...f, ibgeCode } : f,
      );
      try {
        await setDoc(doc(db, "users", uid), { favoriteCities: updated }, { merge: true });
      } catch {
        // Tenta de novo na próxima vez que a cidade for aberta.
      }
    },
    [uid, favorites],
  );

  return { favorites, loaded, addFavorite, removeFavorite, attachIbgeCode, maxFavorites: MAX_FAVORITES };
}
