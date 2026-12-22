import { useEffect, useState } from "react";
import { CloudSun, Mail, Lock, Loader2 } from "lucide-react";
import {
  auth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  sendPasswordResetEmail,
  googleProvider,
} from "../lib/firebase";
import { sendVerificationEmail } from "../lib/emailVerification";
import { clearDeletedNotice, deletedNotice as readDeletedNotice } from "../lib/accountDeletion";
import { SIGNUP_PATH } from "./LinkModal";

// Senha nova: no mínimo 8 caracteres (antes 6). Quem já tem senha de 6 ou
// 7 continua entrando; o Firebase (política de senha no console) pode
// pedir a troca.
const MIN_PASSWORD = 8;

const ERROR_MESSAGES: Record<string, string> = {
  "auth/invalid-credential": "E-mail ou senha incorretos.",
  "auth/email-already-in-use": "Este e-mail já está cadastrado. Tente entrar.",
  "auth/weak-password": "A senha precisa ter pelo menos 8 caracteres.",
  "auth/password-does-not-meet-requirements":
    "Sua senha precisa ter pelo menos 8 caracteres. Se ela é antiga e mais curta, use \"Esqueci minha senha\" para criar uma nova.",
  "auth/user-disabled":
    "Esta conta foi bloqueada pela administração do ClimaAgora. Se acha que é um engano, escreva para admmeuarmazem@gmail.com.",
  "auth/network-request-failed": "Sem conexão. Verifique a internet e tente de novo.",
  "auth/invalid-email": "Digite um e-mail válido.",
  "auth/popup-closed-by-user": "Login com Google cancelado.",
  "auth/user-not-found": "Não encontramos uma conta com esse e-mail.",
  "auth/too-many-requests": "Muitas tentativas. Aguarde um pouco antes de tentar de novo.",
  "auth/popup-blocked": "O navegador bloqueou a janela do Google. Permita pop-ups para este site e tente de novo.",
  "auth/cancelled-popup-request": "Login com Google cancelado.",
  "auth/operation-not-allowed":
    "Este tipo de login está desligado no Firebase (Authentication → Sign-in method).",
  "auth/unauthorized-domain":
    "Este endereço não está autorizado no Firebase (Authentication → Settings → Authorized domains).",
  "auth/operation-not-supported-in-this-environment":
    "Login com Google não funciona aqui dentro. Abra o ClimaAgora direto no navegador ou entre com e-mail e senha.",
  "auth/web-storage-unsupported":
    "O navegador está bloqueando o armazenamento do site. Abra o ClimaAgora direto no navegador (fora de outro app).",
  "auth/internal-error": "O login falhou no navegador. Atualize a página e tente de novo.",
  "auth/missing-recaptcha-token": "A verificação anti-robô não carregou. Atualize a página e tente de novo.",
  "auth/invalid-recaptcha-token": "A verificação anti-robô falhou. Atualize a página e tente de novo.",
  "auth/recaptcha-not-enabled": "A verificação anti-robô não carregou. Atualize a página e tente de novo.",
};

// Código desconhecido: mostra o código junto, para dar para saber o motivo
// (antes qualquer erro virava a mesma frase e escondia a causa).
function friendlyError(code: string, message = ""): string {
  if (ERROR_MESSAGES[code]) return ERROR_MESSAGES[code];
  if (/requests-from-referer|API_KEY_HTTP_REFERRER_BLOCKED|api-key-not-valid/i.test(`${code} ${message}`)) {
    return "A chave do Firebase não aceita pedidos deste endereço (restrição da chave de API no Google Cloud).";
  }
  return `Não foi possível entrar. Tente novamente.${code ? ` (código: ${code})` : ""}`;
}

export function LoginScreen() {
  // Quem chega pelo link de cadastro (tela "Link") já abre em "Criar conta".
  const [mode, setMode] = useState<"signin" | "signup">(() =>
    window.location.pathname.replace(/\/+$/, "") === SIGNUP_PATH ? "signup" : "signin",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [deletedNotice, setDeletedNotice] = useState<"done" | "partial" | null>(null);

  // Acabou de excluir a própria conta: confirma na tela de entrada.
  useEffect(() => {
    const notice = readDeletedNotice();
    if (!notice) return;
    setDeletedNotice(notice);
    const id = setTimeout(clearDeletedNotice, 15_000);
    return () => clearTimeout(id);
  }, []);

  async function handleForgotPassword() {
    setError(null);
    setResetSent(false);
    if (!email.trim()) {
      setError("Digite seu e-mail no campo acima primeiro, depois clique em \"Esqueci minha senha\".");
      return;
    }
    setResetting(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setResetSent(true);
    } catch (err: any) {
      setError(friendlyError(err?.code || "", err?.message || ""));
    } finally {
      setResetting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setDeletedNotice(null);
    clearDeletedNotice();
    if (mode === "signup" && password.length < MIN_PASSWORD) {
      setError(`A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.`);
      return;
    }
    setLoading(true);
    try {
      if (mode === "signin") {
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        // Link de confirmação. Se o envio falhar, a tela "Confirme seu
        // e-mail" mostra o botão "Enviar link de confirmação" (não afirma
        // que enviou).
        await sendVerificationEmail(cred.user).catch(() => {});
      }
    } catch (err: any) {
      setError(friendlyError(err?.code || "", err?.message || ""));
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    setLoading(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      setError(friendlyError(err?.code || "", err?.message || ""));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="sky-clear-night relative min-h-dvh flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm animate-fade-in">
        <div className="flex flex-col items-center gap-3 mb-10">
          <div className="glass w-16 h-16 rounded-2xl flex items-center justify-center">
            <CloudSun className="w-8 h-8" strokeWidth={1.5} />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">ClimaAgora</h1>
          <p className="text-sm text-white/65">Clima e alertas oficiais, sem enrolação.</p>
        </div>

        <form onSubmit={handleSubmit} className="glass rounded-3xl p-6 flex flex-col gap-4">
          <div className="flex gap-1 p-1 bg-black/20 rounded-full mb-1">
            <button
              type="button"
              onClick={() => setMode("signin")}
              className={`flex-1 py-2 rounded-full text-sm font-semibold transition ${
                mode === "signin" ? "bg-white/15 text-white" : "text-white/65"
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => setMode("signup")}
              className={`flex-1 py-2 rounded-full text-sm font-semibold transition ${
                mode === "signup" ? "bg-white/15 text-white" : "text-white/65"
              }`}
            >
              Criar conta
            </button>
          </div>

          <label className="flex items-center gap-3 bg-black/20 rounded-xl px-4 py-3">
            <Mail className="w-4 h-4 text-white/65" />
            <input
              type="email"
              required
              placeholder="E-mail"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="bg-transparent outline-none text-sm flex-1 placeholder:text-white/65"
            />
          </label>

          <label className="flex items-center gap-3 bg-black/20 rounded-xl px-4 py-3">
            <Lock className="w-4 h-4 text-white/65" />
            <input
              type="password"
              required
              minLength={mode === "signup" ? MIN_PASSWORD : 6}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              placeholder={mode === "signup" ? `Senha (mínimo ${MIN_PASSWORD} caracteres)` : "Senha"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="bg-transparent outline-none text-sm flex-1 placeholder:text-white/65"
            />
          </label>

          {mode === "signin" && (
            <button
              type="button"
              onClick={handleForgotPassword}
              disabled={resetting}
              className="self-end text-xs text-white/65 underline underline-offset-2 -mt-1 disabled:opacity-50"
            >
              {resetting ? "Enviando..." : "Esqueci minha senha"}
            </button>
          )}

          {deletedNotice === "done" && (
            <p role="status" className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2">
              Sua conta e os seus dados foram excluídos.
            </p>
          )}
          {deletedNotice === "partial" && (
            <p role="alert" className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
              Seus dados foram apagados, mas a exclusão do login não terminou. Entre de novo e toque
              outra vez em "Excluir minha conta".
            </p>
          )}

          {resetSent && (
            <p className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2">
              Link de redefinição enviado para {email}. Confira sua caixa de
              entrada (e o spam).
            </p>
          )}

          {error && (
            <p role="alert" className="text-xs text-red-300 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mt-1 bg-white text-slate-900 font-semibold text-sm rounded-xl py-3 flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {mode === "signin" ? "Entrar" : "Criar conta"}
          </button>

          <div className="flex items-center gap-3 my-1">
            <div className="h-px bg-white/10 flex-1" />
            <span className="text-xs text-white/65">ou</span>
            <div className="h-px bg-white/10 flex-1" />
          </div>

          <button
            type="button"
            onClick={handleGoogle}
            disabled={loading}
            className="bg-black/20 border border-white/10 rounded-xl py-3 text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-60"
          >
            Continuar com Google
          </button>
        </form>
      </div>
    </div>
  );
}
