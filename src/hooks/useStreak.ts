import { useEffect, useRef, useState } from "react";
import { db, doc, setDoc } from "../lib/firebase";

interface StreakData {
  currentStreak: number;
  longestStreak: number;
  lastCheckInDate: string | null;
}

function todayStr(): string {
  // IMPORTANTE: toISOString() sempre retorna UTC, nunca o horário local
  // — usar isso aqui faria o "dia" virar à meia-noite UTC (21h em
  // horário de Brasília), não à meia-noite real do aparelho do usuário.
  // Construímos a string manualmente a partir dos componentes LOCAIS de
  // data (getFullYear/getMonth/getDate), que respeitam o fuso horário
  // real do dispositivo, seja qual for (funciona igual em qualquer
  // fuso do Brasil, sem precisar fixar "America/Sao_Paulo").
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function daysBetween(a: string, b: string): number {
  const diffMs = new Date(b).getTime() - new Date(a).getTime();
  return Math.round(diffMs / 86_400_000);
}

// Ofensiva de consistência: conta dias consecutivos REAIS em que o
// usuário abriu o app — não é fabricado, é literalmente a contagem de
// visitas em dias diferentes, com continuidade quebrada se ele pular
// um dia. Gravado no Firestore para persistir entre sessões/aparelhos.
export function useStreak(uid: string | null, userData?: Record<string, any>): StreakData | null {
  const [streak, setStreak] = useState<StreakData | null>(null);
  const doneForRef = useRef<string | null>(null);

  // Roda UMA vez por conta e por abertura, assim que o documento do
  // usuário (já carregado pelo useAuth) estiver disponível — sem leitura
  // extra do banco.
  useEffect(() => {
    if (!uid || !userData || doneForRef.current === uid) return;
    doneForRef.current = uid;

    const today = todayStr();
    const lastCheckIn: string | null =
      typeof userData.lastCheckInDate === "string" ? userData.lastCheckInDate : null;
    let currentStreak = Number.isInteger(userData.currentStreak) ? (userData.currentStreak as number) : 0;
    let longestStreak = Number.isInteger(userData.longestStreak) ? (userData.longestStreak as number) : 0;

    if (lastCheckIn === today) {
      // Já contabilizado hoje — só mostra o valor atual.
    } else if (lastCheckIn && daysBetween(lastCheckIn, today) === 1) {
      // Veio no dia seguinte ao último check-in -> continua a sequência.
      currentStreak += 1;
    } else {
      // Primeira vez, ou pulou um ou mais dias -> reinicia em 1.
      currentStreak = 1;
    }
    longestStreak = Math.max(longestStreak, currentStreak);
    setStreak({ currentStreak, longestStreak, lastCheckInDate: today });

    if (lastCheckIn !== today) {
      setDoc(
        doc(db, "users", uid),
        { currentStreak, longestStreak, lastCheckInDate: today },
        { merge: true },
      ).catch(() => {
        // Sem rede agora: conta de novo na próxima abertura.
      });
    }
  }, [uid, userData]);

  return streak;
}
