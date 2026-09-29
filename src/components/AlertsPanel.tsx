import { AlertTriangle, ChevronDown, CloudOff } from "lucide-react";
import { useState } from "react";
import type { InmetAlert } from "../types";

// Estilo por nível de severidade real do INMET: 1=Perigo Potencial (amarelo),
// 2=Perigo (laranja), 3=Grande Perigo (vermelho).
const LEVEL_STYLES: Record<number, { bg: string; border: string; text: string }> = {
  1: { bg: "bg-amber-500/15", border: "border-amber-500/30", text: "text-amber-200" },
  2: { bg: "bg-orange-500/15", border: "border-orange-500/30", text: "text-orange-200" },
  3: { bg: "bg-red-500/15", border: "border-red-500/30", text: "text-red-200" },
};

function formatDateTime(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function periodText(alert: InmetAlert): string {
  const start = formatDateTime(alert.startsAt);
  const end = formatDateTime(alert.endsAt);
  if (start && end) return `${start} até ${end}`;
  if (end) return `até ${end}`;
  if (start) return `a partir de ${start}`;
  return "Período não informado pelo INMET";
}

function AlertCard({ alert }: { alert: InmetAlert }) {
  const [expanded, setExpanded] = useState(false);
  const style = LEVEL_STYLES[alert.level] ?? LEVEL_STYLES[1];

  return (
    <div className={`rounded-2xl border ${style.bg} ${style.border} p-4`}>
      <button
        onClick={() => setExpanded((e) => !e)}
        aria-expanded={expanded}
        className="w-full flex items-start gap-3 text-left"
      >
        <AlertTriangle className={`w-5 h-5 shrink-0 mt-0.5 ${style.text}`} />
        <div className="flex-1 min-w-0">
          <p className={`font-semibold text-sm ${style.text}`}>{alert.event}</p>
          <p className="text-xs text-white/70 mt-0.5">{alert.severity}</p>
          <p className="text-xs text-white/70 mt-0.5">{periodText(alert)}</p>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-white/60 shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`}
        />
      </button>
      {expanded && (
        <div className="mt-3 pl-8 text-sm text-white/80 leading-relaxed space-y-2 animate-fade-in">
          <p>{alert.description}</p>
          {alert.instructions && <p className="text-white/70 text-xs">{alert.instructions}</p>}
        </div>
      )}
    </div>
  );
}

export function AlertsPanel({ alerts, available = true }: { alerts: InmetAlert[]; available?: boolean }) {
  // Não deu para consultar: diz isso claramente (antes a falha virava
  // "nenhum alerta" e o card simplesmente sumia).
  if (!available) {
    return (
      <div className="px-5 mt-5">
        <div className="glass rounded-2xl p-4 flex items-start gap-3">
          <CloudOff className="w-5 h-5 shrink-0 mt-0.5 text-white/70" />
          <div className="text-sm text-white/80">
            <p className="font-semibold">Não foi possível verificar os alertas oficiais agora.</p>
            <p className="text-xs text-white/70 mt-1">
              Tente de novo em alguns minutos. Em emergência, ligue 199 (Defesa Civil).
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Sem alerta real: o card não aparece (nada de "situação estável"
  // decorativo sem verificação por trás).
  if (alerts.length === 0) return null;

  const now = alerts.filter((a) => !a.future);
  const next = alerts.filter((a) => a.future);

  return (
    <div className="px-5 mt-5">
      <p className="text-[11px] font-semibold text-white/60 uppercase tracking-wide mb-2 px-1">
        Alertas Oficiais
      </p>
      {now.length > 0 && (
        <div className="flex flex-col gap-2.5">
          {next.length > 0 && <p className="text-xs font-semibold text-white/70 px-1">Agora</p>}
          {now.map((a) => (
            <AlertCard key={a.id} alert={a} />
          ))}
        </div>
      )}
      {next.length > 0 && (
        <div className={`flex flex-col gap-2.5 ${now.length > 0 ? "mt-4" : ""}`}>
          <p className="text-xs font-semibold text-white/70 px-1">Próximos dias</p>
          {next.map((a) => (
            <AlertCard key={a.id} alert={a} />
          ))}
        </div>
      )}
      <p className="text-[11px] text-white/65 mt-2 px-1">
        Avisos oficiais do{" "}
        <a
          href="https://alertas2.inmet.gov.br"
          target="_blank"
          rel="noopener noreferrer"
          className="underline"
        >
          INMET
        </a>
        . Em emergência, ligue 199 (Defesa Civil).
      </p>
    </div>
  );
}
