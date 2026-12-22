import { useRef, useState } from "react";
import { Check, Copy, Link2, MessageCircle, Share2, X } from "lucide-react";
import { Dialog } from "./Dialog";

// Tela "Link": o link que abre o ClimaAgora direto na tela de cadastro
// (a tela de entrada lê /cadastro e já começa em "Criar conta").
export const SIGNUP_PATH = "/cadastro";

const SHARE_TEXT = "Crie sua conta no ClimaAgora: clima, previsão e alertas oficiais.";

export function LinkModal({ onClose }: { onClose: () => void }) {
  const link = `${window.location.origin}${SIGNUP_PATH}`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<"copied" | "manual" | null>(null);
  const canShare = typeof navigator.share === "function";

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setStatus("copied");
    } catch {
      // Sem permissão de área de transferência (ex.: app embutido): seleciona
      // o link para a pessoa copiar.
      inputRef.current?.select();
      setStatus("manual");
    }
  }

  async function share() {
    try {
      await navigator.share({ title: "ClimaAgora", text: SHARE_TEXT, url: link });
    } catch {
      // Cancelado pela pessoa: nada a fazer.
    }
  }

  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`${SHARE_TEXT} ${link}`)}`;

  return (
    <Dialog
      onClose={onClose}
      labelledBy="link-titulo"
      maxWidth="24rem"
      sheet
      className="rounded-t-3xl sm:rounded-3xl p-5 flex flex-col gap-4 animate-fade-in"
    >
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
          <Link2 className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" />
        </div>
        <div className="flex-1 min-w-0">
          <h2 id="link-titulo" className="font-bold text-base">
            Link
          </h2>
          <p className="text-xs text-white/65">Convide alguém para o ClimaAgora</p>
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

      <p className="text-xs text-white/65 leading-relaxed">
        Quem abrir este link cai direto na tela de cadastro. Depois de criar a conta e confirmar o
        e-mail, já pode usar o app.
      </p>

      <label className="flex flex-col gap-1">
        <span className="text-xs text-white/65">Link de cadastro</span>
        <input
          ref={inputRef}
          readOnly
          value={link}
          onFocus={(e) => e.currentTarget.select()}
          className="bg-black/20 rounded-xl px-4 py-3 text-sm outline-none"
        />
      </label>

      {status === "copied" && (
        <p role="status" className="text-xs text-emerald-200 bg-emerald-500/10 rounded-lg px-3 py-2">
          Link copiado.
        </p>
      )}
      {status === "manual" && (
        <p role="status" className="text-xs text-amber-200 bg-amber-500/10 rounded-lg px-3 py-2">
          Não deu para copiar sozinho. O link está selecionado: copie pelo menu do navegador.
        </p>
      )}

      <button
        onClick={copy}
        className="flex items-center justify-center gap-2 bg-white text-slate-900 rounded-xl py-3 text-sm font-semibold"
      >
        {status === "copied" ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
        Copiar link
      </button>
      {canShare && (
        <button
          onClick={share}
          className="flex items-center justify-center gap-2 bg-white/10 rounded-xl py-3 text-sm font-semibold"
        >
          <Share2 className="w-4 h-4" />
          Compartilhar
        </button>
      )}
      <a
        href={whatsapp}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-center gap-2 bg-white/5 rounded-xl py-3 text-sm font-medium"
      >
        <MessageCircle className="w-4 h-4" />
        Enviar pelo WhatsApp
      </a>
    </Dialog>
  );
}
