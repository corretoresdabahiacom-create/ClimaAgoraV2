import { ScrollText, X } from "lucide-react";
import { TERMS_VERSION } from "../types";
import { Dialog } from "./Dialog";
import { TermsBody } from "./TermsBody";

// Leitura dos Termos depois do aceite (Minha conta e rodapé de fontes).
export function TermsModal({ onClose }: { onClose: () => void }) {
  return (
    <Dialog
      onClose={onClose}
      labelledBy="termos-titulo"
      sheet
      className="rounded-t-3xl sm:rounded-3xl p-5 flex flex-col gap-3 animate-fade-in"
    >
      <div className="flex items-center gap-3 shrink-0">
        <ScrollText className="w-5 h-5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
        <div className="flex-1">
          <h2 id="termos-titulo" className="font-bold text-base leading-tight">
            Termos e privacidade
          </h2>
          <p className="text-xs text-white/65">Versão {TERMS_VERSION}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="rounded-full p-2 -m-1 text-white/70 hover:bg-white/10"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
      <div
        tabIndex={0}
        role="region"
        aria-label="Texto dos termos"
        className="overflow-y-auto min-h-0 text-sm text-white/75 leading-relaxed flex flex-col gap-4 pr-1 rounded-lg"
      >
        <TermsBody />
      </div>
    </Dialog>
  );
}
