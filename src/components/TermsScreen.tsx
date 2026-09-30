import { useState } from "react";
import { ScrollText, Loader2 } from "lucide-react";
import { db, doc, updateDoc, serverTimestamp, signOut } from "../lib/firebase";
import { TERMS_VERSION } from "../types";
import { AccountModal } from "./AccountModal";
import { TermsBody } from "./TermsBody";

export function TermsScreen({ uid }: { uid: string }) {
  const [checked, setChecked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAccount, setShowAccount] = useState(false);

  async function handleAccept() {
    setLoading(true);
    setError(null);
    try {
      await updateDoc(doc(db, "users", uid), {
        termsAcceptedAt: new Date().toISOString(),
        termsVersion: TERMS_VERSION,
        // Hora oficial do aceite, carimbada pelo servidor do Firebase (a
        // hora do aparelho pode estar errada ou ser alterada).
        termsAcceptedServerAt: serverTimestamp(),
      });
      // O onSnapshot do useAuth já vai refletir a mudança e navegar para a Home.
    } catch {
      setError("Não foi possível registrar o aceite. Verifique a internet e tente de novo.");
      setLoading(false);
    }
  }

  return (
    <div className="sky-cloudy-night relative min-h-dvh flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-md glass rounded-3xl p-6 flex flex-col gap-4 max-h-[85vh] animate-fade-in">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
            <ScrollText className="w-5 h-5" strokeWidth={1.5} />
          </div>
          <div>
            <h1 className="font-bold text-lg leading-tight">Termos e Condições</h1>
            <p className="text-xs text-white/58">Versão {TERMS_VERSION}</p>
          </div>
        </div>

        <div className="overflow-y-auto text-sm text-white/70 leading-relaxed flex flex-col gap-4 pr-1">
          <TermsBody />
        </div>

        <label className="flex items-start gap-3 text-xs text-white/60 mt-1">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
            className="mt-0.5 accent-white"
          />
          Li e aceito os termos e condições de uso do ClimaAgora.
        </label>

        {error && (
          <p role="alert" className="text-xs text-red-300">
            {error}
          </p>
        )}

        <button
          onClick={handleAccept}
          disabled={!checked || loading}
          className="bg-white text-slate-900 font-semibold text-sm rounded-xl py-3 flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {loading && <Loader2 className="w-4 h-4 animate-spin" />}
          Continuar
        </button>
        <div className="flex justify-center gap-4 text-xs">
          <button onClick={() => signOut()} className="text-white/65 underline underline-offset-2 py-1">
            Não aceito — sair
          </button>
          <button onClick={() => setShowAccount(true)} className="text-red-200/90 underline underline-offset-2 py-1">
            Excluir minha conta
          </button>
        </div>
      </div>
      {showAccount && <AccountModal onClose={() => setShowAccount(false)} />}
    </div>
  );
}
