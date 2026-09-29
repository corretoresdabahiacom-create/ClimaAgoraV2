import { useEffect } from "react";
import { db, doc, updateDoc, serverTimestamp } from "../lib/firebase";

// Pulsação que alimenta o "Online agora" do painel admin.
//
// Antes: uma gravação a cada 30 s, também com a aba escondida — cerca de
// 120 gravações por hora de app aberto, e a cota grátis do Firestore
// (20 mil gravações/dia) acabava com ~166 horas de uso somadas.
// Agora: uma gravação a cada 5 min, e só com o app VISÍVEL na tela
// (12 por hora, 10 vezes menos). Ao voltar para o app, pulsa na hora.
export const HEARTBEAT_INTERVAL_MS = 5 * 60_000;

// "Online agora" = pulsou nos últimos 6 minutos (intervalo + folga).
// Não é presença instantânea, mas é um dado real, nunca uma estimativa.
export const ONLINE_THRESHOLD_MS = HEARTBEAT_INTERVAL_MS + 60_000;

export function useHeartbeat(uid: string | null) {
  useEffect(() => {
    if (!uid) return;

    let lastBeat = 0;
    const beat = () => {
      if (document.visibilityState !== "visible") return;
      // Evita pulsos repetidos quando a aba alterna rápido.
      if (Date.now() - lastBeat < 60_000) return;
      lastBeat = Date.now();
      updateDoc(doc(db, "users", uid), { lastActiveAt: serverTimestamp() }).catch(() => {
        // Falha de heartbeat não deve quebrar a experiência do usuário.
      });
    };

    beat();
    const interval = setInterval(beat, HEARTBEAT_INTERVAL_MS);
    const onVisibility = () => beat();
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [uid]);
}
