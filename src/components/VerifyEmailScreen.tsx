import { useEffect, useState } from "react";
import { MailCheck, Loader2 } from "lucide-react";
import { auth, getIdToken, reload, signOut } from "../lib/firebase";
import { sendVerificationEmail, verificationAlreadySent } from "../lib/emailVerification";
import { AccountModal } from "./AccountModal";

// Conta nova de e-mail e senha: só entra depois de confirmar o e-mail.
export function VerifyEmailScreen({ onVerified }: { onVerified: () => void }) {
  const user = auth.currentUser;
  const [busy, setBusy] = useState<"check" | "resend" | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [cooldown, setCooldown] = useState(0);
  // Contas antigas (de antes desta exigência) ou envio que falhou no
  // cadastro: ainda não há link na caixa de entrada.
  const [sent, setSent] = useState(() => !!user && verificationAlreadySent(user.uid));
  const [showAccount, setShowAccount] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  async function check() {
    if (!user) return;
    setBusy("check");
    setMessage(null);
    try {
      await reload(user);
      if (user.emailVerified) {
        await getIdToken(user, true); // token novo já com "e-mail confirmado"
        onVerified();
        return;
      }
      setMessage({ tone: "error", text: "Ainda não aparece como confirmado. Abra o link do e-mail e tente de novo." });
    } catch {
      setMessage({ tone: "error", text: "Sem conexão. Tente de novo." });
    }
    setBusy(null);
  }

  async function resend() {
    if (!user) return;
    setBusy("resend");
    setMessage(null);
    try {
      await sendVerificationEmail(user);
      setMessage({ tone: "ok", text: `${sent ? "Enviamos outro link" : "Link enviado"} para ${user.email}. Confira também o spam.` });
      setSent(true);
      setCooldown(60);
    } catch (err: any) {
      setMessage({
        tone: "error",
        text:
          err?.code === "auth/too-many-requests"
            ? "Muitos envios seguidos. Aguarde alguns minutos."
            : "Não foi possível enviar agora. Tente de novo.",
      });
    }
    setBusy(null);
  }

  return (
    <div className="sky-clear-night relative min-h-dvh flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm glass rounded-3xl p-6 flex flex-col gap-4 animate-fade-in">
        <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center">
          <MailCheck className="w-6 h-6" strokeWidth={1.5} />
        </div>
        <h1 className="text-lg font-bold">Confirme seu e-mail</h1>
        {sent ? (
          <p className="text-sm text-white/75 leading-relaxed">
            Enviamos um link de confirmação para <strong className="text-white">{user?.email}</strong>. Abra o
            e-mail, toque no link e depois volte aqui e toque em "Já confirmei".
          </p>
        ) : (
          <p className="text-sm text-white/75 leading-relaxed">
            Para continuar usando o ClimaAgora, confirme que o e-mail{" "}
            <strong className="text-white">{user?.email}</strong> é seu. Toque em "Enviar link de confirmação",
            abra o e-mail, toque no link e volte aqui.
          </p>
        )}
        {message && (
          <p
            role={message.tone === "error" ? "alert" : "status"}
            className={`text-xs rounded-lg px-3 py-2 ${
              message.tone === "ok" ? "text-emerald-200 bg-emerald-500/10" : "text-red-200 bg-red-500/10"
            }`}
          >
            {message.text}
          </p>
        )}
        {sent ? (
          <>
            <button
              onClick={check}
              disabled={busy !== null}
              className="bg-white text-slate-900 font-semibold text-sm rounded-xl py-3 flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {busy === "check" && <Loader2 className="w-4 h-4 animate-spin" />}
              Já confirmei
            </button>
            <button
              onClick={resend}
              disabled={busy !== null || cooldown > 0}
              className="bg-black/20 border border-white/10 rounded-xl py-3 text-sm font-medium disabled:opacity-60"
            >
              {cooldown > 0 ? `Reenviar e-mail (${cooldown}s)` : "Reenviar e-mail"}
            </button>
          </>
        ) : (
          <>
            <button
              onClick={resend}
              disabled={busy !== null}
              className="bg-white text-slate-900 font-semibold text-sm rounded-xl py-3 flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {busy === "resend" && <Loader2 className="w-4 h-4 animate-spin" />}
              Enviar link de confirmação
            </button>
            <button
              onClick={check}
              disabled={busy !== null}
              className="bg-black/20 border border-white/10 rounded-xl py-3 text-sm font-medium disabled:opacity-60"
            >
              Já confirmei
            </button>
          </>
        )}
        <div className="flex justify-center gap-4 text-xs">
          <button onClick={() => signOut()} className="text-white/70 underline underline-offset-2 py-1">
            Sair e usar outro e-mail
          </button>
          <button onClick={() => setShowAccount(true)} className="text-red-200/90 underline underline-offset-2 py-1">
            Excluir esta conta
          </button>
        </div>
      </div>
      {showAccount && <AccountModal onClose={() => setShowAccount(false)} />}
    </div>
  );
}
