import { ScrollText, X } from "lucide-react";
import { TERMS_VERSION } from "../types";
import { useDialogFocus } from "../lib/useDialogFocus";
import { TermsBody } from "./TermsBody";

// Leitura dos Termos depois do aceite (Minha conta e rodapé de fontes).
export function TermsModal({ onClose }: { onClose: () => void }) {
  const ref = useDialogFocus<HTMLDivElement>(onClose);
  return (
    <div
      className="fixed inset-0 z-[85] bg-black/60 flex items-center justify-center p-4"
      onClick={(e) => {
        // pode estar aberta por cima de "Minha conta": o clique não passa adiante
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="termos-titulo"
        tabIndex={-1}
        className="w-full max-w-md rounded-3xl p-5 flex flex-col gap-3 max-h-[88vh] outline-none animate-fade-in border border-white/10"
        style={{ background: "var(--bg)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <ScrollText className="w-5 h-5 shrink-0" strokeWidth={1.5} />
          <div className="flex-1">
            <h2 id="termos-titulo" className="font-bold text-base leading-tight">
              Termos e privacidade
            </h2>
            <p className="text-xs text-white/60">Versão {TERMS_VERSION}</p>
          </div>
          <button onClick={onClose} aria-label="Fechar" className="rounded-full p-2 -m-1 text-white/70 hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto text-sm text-white/70 leading-relaxed flex flex-col gap-4 pr-1">
          <TermsBody />
        </div>
      </div>
    </div>
  );
}
