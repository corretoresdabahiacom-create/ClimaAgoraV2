import { useId, useState } from "react";
import { Bell, BellOff, BellRing, Loader2, TriangleAlert } from "lucide-react";
import type { PushStatus } from "../hooks/usePushNotifications";

interface Props {
  status: PushStatus;
  /** Desativou de propósito neste aparelho (ou na conta, pela versão antiga). */
  disabledByUser: boolean;
  favoritesCount: number;
  onEnable: () => Promise<{ ok: boolean; reason?: string }>;
  onDisable: () => Promise<{ ok: boolean }>;
}

// iPhone/iPad só recebem push de site aberto pela Tela de Início (iOS 16.4+).
function iosOutsideHomeScreen(): boolean {
  if (typeof navigator === "undefined") return false;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone =
    (typeof window !== "undefined" && window.matchMedia?.("(display-mode: standalone)").matches) ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return ios && !standalone;
}

// Card SEMPRE visível (só espera o estado ser conhecido). A escolha vale
// para ESTE aparelho; o texto diz exatamente o que chega como notificação.
export function PushNotificationCard({ status, disabledByUser, favoritesCount, onEnable, onDisable }: Props) {
  const [showRisk, setShowRisk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const riskId = useId();
  if (status === "loading") return null;

  async function run(action: "enable" | "disable") {
    setBusy(true);
    setMessage(null);
    const result = action === "enable" ? await onEnable() : await onDisable();
    setBusy(false);
    // Permissão negada já aparece na descrição do card ("Bloqueadas...").
    if (!result.ok && (result as { reason?: string }).reason !== "denied") {
      setMessage(
        action === "enable"
          ? "Não foi possível ativar agora. Confira a conexão e tente de novo."
          : "Não foi possível desativar agora. Confira a conexão e tente de novo.",
      );
    }
  }

  const icon =
    status === "enabled" ? (
      <BellRing className="w-5 h-5 text-emerald-300" aria-hidden="true" />
    ) : status === "denied" || status === "unsupported" ? (
      <BellOff className="w-5 h-5 text-white/65" aria-hidden="true" />
    ) : (
      <Bell className="w-5 h-5 text-white/65" aria-hidden="true" />
    );

  const description =
    status === "unsupported"
      ? iosOutsideHomeScreen()
        ? "No iPhone, as notificações só funcionam com o app aberto pela Tela de Início: no Safari, toque em Compartilhar → Adicionar à Tela de Início e abra o ClimaAgora por lá."
        : "Este navegador não recebe notificações push."
      : status === "enabled"
        ? "Ativadas neste aparelho."
        : status === "denied"
          ? "Bloqueadas nas configurações do navegador. Para reativar, permita notificações para este site nas configurações dele."
          : status === "disabled"
            ? disabledByUser
              ? "Desativadas neste aparelho. Seus outros aparelhos continuam como estão."
              : "Ainda não ativadas neste aparelho."
            : "Receba um aviso quando surgir um alerta oficial novo.";

  const canAct = status === "default" || status === "disabled" || status === "enabled";
  const btn = "text-xs font-semibold rounded-xl px-3 py-2 shrink-0 flex items-center gap-1.5 disabled:opacity-60";

  return (
    <div className="px-5 mt-5">
      <div className="glass rounded-3xl p-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0">{icon}</div>
          <div className="flex-1">
            <h2 className="text-sm font-semibold">Notificações push</h2>
            <p className="text-xs text-white/65 mt-0.5">{description}</p>
          </div>

          {(status === "default" || status === "disabled") && (
            <button type="button" disabled={busy} onClick={() => run("enable")} className={`${btn} bg-white text-slate-900`}>
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
              {status === "disabled" && disabledByUser ? "Reativar" : "Ativar"}
            </button>
          )}
          {status === "enabled" && (
            <button type="button" disabled={busy} onClick={() => run("disable")} className={`${btn} glass text-white/75`}>
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
              Desativar
            </button>
          )}
        </div>

        {message && (
          <p role="alert" className="text-xs text-red-300 bg-red-500/10 rounded-lg px-3 py-2 mt-3">
            {message}
          </p>
        )}

        {status !== "unsupported" && (
          <p className="text-xs text-white/65 leading-relaxed mt-3">
            Chega como notificação: alerta oficial <strong className="text-white/80">novo do INMET</strong> para as
            suas <strong className="text-white/80">cidades favoritas</strong> (conferido a cada 30 minutos) e
            comunicados da administração. Os Alertas Personalizados (chuva, UV, calor, frio) e a cidade aberta
            agora, se não for favorita, aparecem só dentro do app.
          </p>
        )}

        {canAct && favoritesCount === 0 && (
          <p className="text-xs text-amber-300 leading-relaxed mt-2">
            Você ainda não salvou nenhuma cidade favorita, então não há alerta do INMET para receber. Use
            "Salvar cidade" no topo da tela.
          </p>
        )}

        {canAct && (
          <button
            type="button"
            onClick={() => setShowRisk((s) => !s)}
            aria-expanded={showRisk}
            aria-controls={riskId}
            className="flex items-center gap-1.5 min-h-8 -mb-1 text-xs text-amber-300 mt-2 rounded-lg"
          >
            <TriangleAlert className="w-3.5 h-3.5" aria-hidden="true" />
            {status === "disabled" && disabledByUser ? "O que você deixa de receber" : "Sobre os riscos desta funcionalidade"}
          </button>
        )}

        {showRisk && (
          <div id={riskId} className="text-xs text-white/65 leading-relaxed mt-2 pt-2 border-t border-white/10 animate-fade-in">
            {status === "disabled" && disabledByUser && (
              <p className="mb-2">
                <strong className="text-white/80">
                  Com as notificações desativadas neste aparelho, ele não avisa automaticamente
                </strong>{" "}
                quando surgir um alerta oficial novo (chuva forte, vendaval etc.) para suas cidades favoritas, nem
                quando a administração enviar um comunicado importante — mesmo com o app fechado. Você ainda vê os
                alertas ativos abrindo o app.
              </p>
            )}
            <p>
              Notificações push podem <strong className="text-white/80">atrasar, falhar ou não chegar</strong> por
              motivos fora do nosso controle — conexão de internet, economia de bateria do aparelho ou o navegador
              estar totalmente fechado. Não é um mecanismo garantido.
            </p>
            <p className="mt-1.5">
              <strong className="text-white/80">Nunca use isso como única fonte</strong> para decisões de segurança.
              Em situação de risco real, consulte a Defesa Civil (199) ou o serviço de meteorologia oficial
              diretamente. O ClimaAgora, seus desenvolvedores e parceiros não se responsabilizam por falha no
              recebimento de notificações.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
