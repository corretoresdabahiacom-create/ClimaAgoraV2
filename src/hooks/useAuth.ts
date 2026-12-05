import { useEffect, useState } from "react";
import {
  auth,
  db,
  doc,
  getDoc,
  setDoc,
  onAuthStateChanged,
  onSnapshot,
  type User,
} from "../lib/firebase";
import type { AppUser } from "../types";
import { isDeletingAccount } from "../lib/accountDeletion";

// Erro ao criar/ler users/{uid}. "permission-denied" quase sempre quer
// dizer que as regras do Firestore publicadas no console não são as deste
// repositório (firestore.rules) — por isso o código aparece na tela.
function accountError(err: unknown): string {
  const code = (err as { code?: string } | null)?.code || "";
  if (code === "permission-denied") {
    return "O banco recusou o acesso à sua conta (permission-denied). As regras do Firestore precisam ser publicadas de novo.";
  }
  return `Não foi possível carregar sua conta. Verifique a internet e tente de novo.${code ? ` (código: ${code})` : ""}`;
}

interface AuthState {
  firebaseUser: User | null;
  appUser: AppUser | null;
  loading: boolean;
  error: string | null;
}

// Login + documento users/{uid} em tempo real.
//
// Correções:
// - O ouvinte do documento agora é cancelado ao sair ou trocar de conta.
//   Antes o "unsubscribe" era devolvido de dentro do callback assíncrono
//   (e ignorado): o ouvinte antigo ficava vivo e dava erro de permissão.
// - Erro de leitura não deixa mais a tela girando para sempre: vira uma
//   mensagem com opção de tentar de novo.
// - O documento inteiro fica em appUser.data, e os outros hooks leem dele
//   (antes eram 6 leituras do mesmo documento a cada abertura).
export function useAuth(): AuthState & { retry: () => void } {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [appUser, setAppUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let unsubDoc: (() => void) | null = null;
    let currentUid: string | null = null;

    const stopDoc = () => {
      unsubDoc?.();
      unsubDoc = null;
    };

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      stopDoc();
      currentUid = user?.uid ?? null;
      setFirebaseUser(user);
      setError(null);
      if (!user) {
        setAppUser(null);
        setLoading(false);
        return;
      }
      setLoading(true);

      const userRef = doc(db, "users", user.uid);
      try {
        const snap = await getDoc(userRef);
        // Cria o documento na primeira vez que a pessoa entra — sempre com
        // role "user". Promoção a admin é manual, no console do Firebase.
        if (!snap.exists()) {
          await setDoc(userRef, {
            email: user.email,
            role: "user",
            termsAcceptedAt: null,
            termsVersion: null,
            createdAt: new Date().toISOString(),
            suspended: false,
          });
        }
      } catch (err) {
        if (currentUid !== user.uid) return; // trocou de conta no meio
        setError(accountError(err));
        setLoading(false);
        return;
      }
      if (currentUid !== user.uid) return;

      // Escuta em tempo real: role, termos, suspensão e os dados do app.
      unsubDoc = onSnapshot(
        userRef,
        (docSnap) => {
          // Conta sendo excluída pela própria pessoa: o documento some um
          // instante antes do logout — não mostra os Termos nesse meio-tempo.
          if (!docSnap.exists() && isDeletingAccount()) return;
          const data = docSnap.data() ?? {};
          setAppUser({
            uid: user.uid,
            email: user.email,
            role: data.role === "admin" ? "admin" : "user",
            termsAcceptedAt: data.termsAcceptedAt ?? null,
            termsVersion: data.termsVersion ?? null,
            suspended: data.suspended === true,
            data,
          });
          setError(null);
          setLoading(false);
        },
        (err) => {
          setError(accountError(err));
          setLoading(false);
        },
      );
    });

    return () => {
      stopDoc();
      unsubAuth();
    };
  }, [attempt]);

  return { firebaseUser, appUser, loading, error, retry: () => setAttempt((n) => n + 1) };
}
