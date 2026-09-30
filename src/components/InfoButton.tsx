import { useId, useState } from "react";
import { Info } from "lucide-react";
import { Dialog } from "./Dialog";

interface Props {
  title: string;
  children: React.ReactNode;
  /** Mantido só por compatibilidade com chamadas antigas — não tem mais
      efeito, o popover é sempre centralizado na tela. */
  align?: "left" | "right";
}

// "i" de ajuda dos cards. Abre uma janela pequena centralizada na tela
// (sem cálculo de posição, então nunca sai cortada), com cor invertida em
// relação ao tema para destacar sem escurecer a tela de trás.
export function InfoButton({ title, children }: Props) {
  const [open, setOpen] = useState(false);
  const titleId = useId();

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        aria-label={`Como funciona: ${title}`}
        aria-haspopup="dialog"
        className="relative w-6 h-6 rounded-full bg-white/10 flex items-center justify-center shrink-0 text-white/70 hover:text-white/90 hover:bg-white/20 transition"
      >
        {/* Área de toque maior que o círculo, sem mexer no layout do título. */}
        <span className="absolute -inset-2" aria-hidden="true" />
        <Info className="w-3.5 h-3.5" />
      </button>

      {open && (
        <Dialog
          onClose={() => setOpen(false)}
          labelledBy={titleId}
          maxWidth="20rem"
          clearBackdrop
          className="is-popover rounded-3xl p-4 animate-fade-in normal-case tracking-normal text-left"
        >
          <p id={titleId} className="font-semibold text-sm mb-2">
            {title}
          </p>
          <div className="info-popover-content popover-soft text-sm leading-relaxed flex flex-col gap-2">
            {children}
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="mt-3 w-full text-center text-sm font-semibold py-2.5 rounded-xl popover-btn"
          >
            Entendi
          </button>
        </Dialog>
      )}
    </>
  );
}
