import { useState } from "react";
import { Bell, BellOff, X } from "lucide-react";

type EnableFn = () => Promise<{ ok: boolean; reason?: string }>;

// Lembrete para quem desativou o push de propósito neste aparelho.
export function PushDisabledReminder({ onReactivate }: { onReactivate: EnableFn }) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  return (
    <div className="px-5 mt-4">
      <div className="glass-strong rounded-2xl p-3.5 flex items-start gap-2.5 border border-amber-400/25 animate-fade-in">
        <BellOff className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="flex-1">
          <p className="text-sm">
            As notificações push estão <strong className="text-white/90">desativadas neste aparelho</strong>. Ele
            não avisa sozinho de novos alertas oficiais.
          </p>
          <button
            type="button"
            onClick={async () => {
              const r = await onReactivate();
              if (r.ok) setDismissed(true);
            }}
            className="min-h-8 -mb-1.5 text-xs font-semibold text-sky-300 mt-0.5 rounded-lg"
          >
            Reativar agora
          </button>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dispensar aviso"
          className="w-8 h-8 -m-1.5 shrink-0 rounded-full flex items-center justify-center text-white/65 hover:bg-white/10"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

const INVITE_KEY = "climaagora-push-convite";

function inviteDismissed(): boolean {
  try {
    return localStorage.getItem(INVITE_KEY) === "dispensado";
  } catch {
    return false;
  }
}

// Convite para ativar, no lugar do pedido automático do navegador (que
// agora só acontece quando a pessoa toca em "Ativar"). "Agora não" some
// com o convite neste aparelho; o card de notificações continua lá.
export function PushInvite({ onEnable }: { onEnable: EnableFn }) {
  const [hidden, setHidden] = useState(inviteDismissed);
  const [busy, setBusy] = useState(false);
  if (hidden) return null;

  function dismiss() {
    try {
      localStorage.setItem(INVITE_KEY, "dispensado");
    } catch {
      /* sem armazenamento: some só nesta visita */
    }
    setHidden(true);
  }

  return (
    <div className="px-5 mt-4">
      <div className="glass-strong rounded-2xl p-3.5 flex items-start gap-2.5 border border-sky-400/25 animate-fade-in">
        <Bell className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="flex-1">
          <p className="text-sm">Quer um aviso quando sair alerta oficial do INMET para as suas cidades favoritas?</p>
          <div className="flex items-center gap-2 mt-2">
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const r = await onEnable();
                setBusy(false);
                // Ativou, ou o navegador recusou: o card de notificações explica o resto.
                if (r.ok || r.reason === "denied") setHidden(true);
              }}
              className="bg-white text-slate-900 text-xs font-semibold rounded-xl px-3 py-2 disabled:opacity-60"
            >
              Ativar notificações
            </button>
            <button type="button" onClick={dismiss} className="text-xs font-semibold text-white/70 px-2 py-2 rounded-xl">
              Agora não
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
