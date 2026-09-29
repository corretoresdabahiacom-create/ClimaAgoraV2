import { useEffect, useRef, useState } from "react";
import { db, doc, setDoc } from "../lib/firebase";
import { ACHIEVEMENTS } from "../lib/achievements";
import type { WeatherData } from "../types";

export function useAchievements(
  uid: string | null,
  weather: WeatherData | null,
  streak: number,
  userData?: Record<string, any>,
) {
  const [unlocked, setUnlocked] = useState<string[]>([]);
  const [justUnlocked, setJustUnlocked] = useState<string | null>(null);
  // Conquistas já salvas vêm do documento do usuário (useAuth, em tempo
  // real). Guardado em ref para não reavaliar a cada atualização do
  // documento — só quando o clima ou a sequência mudam.
  const savedRef = useRef<string[]>([]);
  savedRef.current = Array.isArray(userData?.unlockedAchievements) ? userData!.unlockedAchievements : [];
  const loaded = !!userData;

  useEffect(() => {
    if (!uid || !weather || !loaded) return;
    const already = savedRef.current;
    const hour = new Date().getHours();
    const newlyUnlocked = ACHIEVEMENTS.filter(
      (a) => !already.includes(a.id) && a.check({ weather, streak, hour }),
    );

    if (newlyUnlocked.length > 0) {
      const updated = [...already, ...newlyUnlocked.map((a) => a.id)];
      setUnlocked(updated);
      setJustUnlocked(newlyUnlocked[0].id); // mostra só uma por vez, a mais recente
      setDoc(doc(db, "users", uid), { unlockedAchievements: updated }, { merge: true }).catch(() => {});
    } else {
      setUnlocked(already);
    }
    // Roda de novo sempre que o clima real mudar (ex: trocou de cidade,
    // ou a condição mudou) — nunca em loop, já que cada conquista só
    // desbloqueia uma vez e fica marcada permanentemente.
  }, [uid, loaded, weather?.weatherCode, weather?.feelsLike, weather?.temp, streak]);

  return { unlocked, justUnlocked, dismissJustUnlocked: () => setJustUnlocked(null) };
}
