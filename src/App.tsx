import { useEffect, useState } from "react";
import { useAuth } from "./hooks/useAuth";
import { useHeartbeat } from "./hooks/useHeartbeat";
import { LoginScreen } from "./components/LoginScreen";
import { TermsScreen } from "./components/TermsScreen";
import { HomeScreen } from "./components/HomeScreen";
import { AdminScreen } from "./components/AdminScreen";
import { SuspendedScreen } from "./components/SuspendedScreen";
import { VerifyEmailScreen } from "./components/VerifyEmailScreen";
import { needsEmailVerification } from "./lib/emailVerification";
import { TERMS_VERSION } from "./types";
import { startForegroundPush } from "./lib/foregroundPush";
import { signOut } from "./lib/firebase";

export default function App() {
  const { firebaseUser, appUser, loading, error, retry } = useAuth();
  const [view, setView] = useState<"home" | "admin">("home");
  // Muda quando a pessoa confirma o e-mail (o objeto do usuário é o mesmo;
  // só o campo emailVerified muda), para a tela ser redesenhada.
  const [, setVerifiedTick] = useState(0);

  useHeartbeat(appUser?.termsAcceptedAt ? appUser.uid : null);

  // Push com o app aberto: ligado em qualquer tela (início, admin...).
  const signedInUid = appUser && !appUser.suspended ? appUser.uid : null;
  useEffect(() => {
    if (!signedInUid) return;
    let stop: (() => void) | undefined;
    let cancelled = false;
    startForegroundPush()
      .then((unsub) => {
        if (cancelled) unsub();
        else stop = unsub;
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [signedInUid]);

  // A abertura animada vive no index.html (aparece antes do JavaScript
  // chegar). Fica pelo menos 1,2 s, para a animação não só piscar.
  useEffect(() => {
    const splash = document.getElementById("splash");
    if (!splash) return;
    if (loading) {
      splash.hidden = false;
      return;
    }
    const id = setTimeout(() => (splash.hidden = true), Math.max(0, 1200 - performance.now()));
    return () => clearTimeout(id);
  }, [loading]);

  if (loading) return null;

  if (firebaseUser && error) {
    return (
      <div className="sky-clear-night min-h-dvh flex items-center justify-center px-6">
        <div className="glass rounded-3xl p-6 max-w-sm w-full flex flex-col gap-4 text-center">
          <p className="text-sm text-white/85">{error}</p>
          <button
            onClick={retry}
            className="bg-white text-slate-900 text-sm font-semibold rounded-xl px-4 py-3"
          >
            Tentar de novo
          </button>
          <button onClick={() => signOut()} className="text-sm text-white/70 underline py-2">
            Sair
          </button>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !appUser) {
    return <LoginScreen />;
  }

  // Verificado ANTES de qualquer outra tela (inclusive antes dos termos e
  // do admin) — uma conta suspensa não deve ver nada além deste aviso,
  // mesmo que seja tecnicamente um admin.
  if (appUser.suspended) {
    return <SuspendedScreen email={appUser.email} />;
  }

  // Conta nova de e-mail e senha: confirma o e-mail antes de tudo.
  if (needsEmailVerification(firebaseUser)) {
    return <VerifyEmailScreen onVerified={() => setVerifiedTick((n) => n + 1)} />;
  }

  if (!appUser.termsAcceptedAt || appUser.termsVersion !== TERMS_VERSION) {
    return <TermsScreen uid={appUser.uid} />;
  }

  if (view === "admin" && appUser.role === "admin") {
    return <AdminScreen currentUser={appUser} onBack={() => setView("home")} />;
  }

  return <HomeScreen user={appUser} onOpenAdmin={() => setView("admin")} />;
}
