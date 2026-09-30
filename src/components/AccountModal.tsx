import { useState } from "react";
import { Loader2, LogOut, ScrollText, Trash2, UserRound, X } from "lucide-react";
import {
  auth,
  EmailAuthProvider,
  googleProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  signOut,
} from "../lib/firebase";
import { deleteMyAccount } from "../lib/accountDeletion";
import { useDialogFocus } from "../lib/useDialogFocus";
import { TermsModal } from "./TermsModal";

// "Minha conta": e-mail, sair e excluir a conta (LGPD, direito de
// eliminação). Excluir pede a senha de novo (ou a conta Google) — o
// servidor só aceita login confirmado nos últimos 5 minutos.

const REAUTH_ERRORS: Record<string, string> = {
  "auth/invalid-credential": "Senha incorreta.",
  "auth/wrong-password": "Senha incorreta.",
  "auth/too-many-requests": "Muitas tentativas. Aguarde um pouco antes de tentar de novo.",
  "auth/popup-closed-by-user": "Confirmação com o Google cancelada.",
  "auth/user-mismatch": "Escolha a mesma conta Google com que você entrou.",
  "auth/network-request-failed": "Sem conexão. Tente de novo.",
};

export function AccountModal({ isAdmin = false, onClose }: { isAdmin?: boolean; onClose: () => void }) {
  const user = auth.currentUser;
  const providers = user?.providerData.map((p) => p.providerId) ?? [];
  const usesPassword = providers.includes("password");
  const [step, setStep] = useState<"menu" | "confirm">("menu");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showTerms, setShowTerms] = useState(false);
  const dialogRef = useDialogFocus<HTMLDivElement>(onClose, !busy && !showTerms);

  async function confirmAndDelete(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setError(null);
    try {
      if (usesPassword) {
        if (!password) {
          setError("Digite sua senha para confirmar.");
          setBusy(false);
          return;
        }
        await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email || "", password));
      } else {
        await reauthenticateWithPopup(user, googleProvider);
      }
    } catch (err: any) {
      setError(REAUTH_ERRORS[err?.code] || "Não foi possível confirmar. Tente de novo.");
      setBusy(false);
      return;
    }
    const result = await deleteMyAccount();
    if (!result.ok) {
      setError(result.error);
      setBusy(false);
    }
    // Deu certo: o logout leva para a tela de entrada, que avisa da exclusão.
  }

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/60 flex items-end sm:items-center justify-center p-4"
      onClick={() => !busy && onClose()}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="minha-conta-titulo"
        tabIndex={-1}
        className="glass-strong w-full max-w-sm rounded-3xl p-5 flex flex-col gap-4 animate-fade-in outline-none"
        style={{ background: "var(--bg)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
            <UserRound className="w-5 h-5" strokeWidth={1.5} />
          </div>
          <div className="flex-1 min-w-0">
            <h2 id="minha-conta-titulo" className="font-bold text-base">
              Minha conta
            </h2>
            <p className="text-xs text-white/65 truncate">{user?.email}</p>
          </div>
          <button
            onClick={onClose}
            disabled={busy}
            aria-label="Fechar"
            className="rounded-full p-2 -m-1 text-white/70 hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {step === "menu" && (
          <>
            <p className="text-xs text-white/65">
              Entrada com {usesPassword ? "e-mail e senha" : "conta Google"}.
            </p>
            <button
              onClick={() => signOut()}
              className="flex items-center justify-center gap-2 bg-white/10 rounded-xl py-3 text-sm font-semibold"
            >
              <LogOut className="w-4 h-4" />
              Sair da conta
            </button>
            <button
              onClick={() => setShowTerms(true)}
              className="flex items-center justify-center gap-2 bg-white/5 rounded-xl py-3 text-sm font-medium"
            >
              <ScrollText className="w-4 h-4" />
              Termos e privacidade
            </button>
            <p className="text-xs text-white/65 leading-relaxed">
              Pedidos sobre os seus dados pessoais (LGPD): canal do encarregado,{" "}
              <a href="mailto:admmeuarmazem@gmail.com" className="text-sky-300 underline">
                admmeuarmazem@gmail.com
              </a>
              .
            </p>

            <div className="border-t border-white/10 pt-4 flex flex-col gap-2">
              <p className="text-sm font-semibold">Excluir minha conta</p>
              {isAdmin ? (
                <p className="text-xs text-white/65 leading-relaxed">
                  Conta de administrador não pode ser excluída pelo app. Tire o papel de admin no
                  console do Firebase antes.
                </p>
              ) : (
                <>
                  <p className="text-xs text-white/65 leading-relaxed">
                    Apaga para sempre o seu cadastro, as cidades favoritas, as preferências de alerta,
                    as conquistas e as notificações deste e dos outros aparelhos.
                  </p>
                  <button
                    onClick={() => setStep("confirm")}
                    className="flex items-center justify-center gap-2 border border-red-400/40 text-red-200 rounded-xl py-3 text-sm font-semibold"
                  >
                    <Trash2 className="w-4 h-4" />
                    Excluir minha conta
                  </button>
                </>
              )}
            </div>
          </>
        )}

        {step === "confirm" && (
          <form onSubmit={confirmAndDelete} className="flex flex-col gap-3">
            <p className="text-sm text-white/85 leading-relaxed">
              Tem certeza? A exclusão <strong>não pode ser desfeita</strong>. Para confirmar que é você,{" "}
              {usesPassword ? "digite a sua senha." : "confirme com a sua conta Google."}
            </p>
            {usesPassword && (
              <input
                type="password"
                autoFocus
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Sua senha"
                aria-label="Sua senha"
                className="bg-black/25 rounded-xl px-4 py-3 text-sm outline-none border border-white/10 focus:border-white/30"
              />
            )}
            {error && (
              <p role="alert" className="text-xs text-red-300 bg-red-500/10 rounded-lg px-3 py-2">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={busy}
              className="flex items-center justify-center gap-2 bg-red-500/85 text-white rounded-xl py-3 text-sm font-semibold disabled:opacity-60"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {usesPassword ? "Excluir para sempre" : "Confirmar com Google e excluir"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setStep("menu");
                setError(null);
                setPassword("");
              }}
              className="text-sm text-white/70 py-2"
            >
              Cancelar
            </button>
          </form>
        )}
      </div>
      {showTerms && <TermsModal onClose={() => setShowTerms(false)} />}
    </div>
  );
}
