import { useState } from "react";
import { Bell, ChevronDown, Settings2, X } from "lucide-react";
import type { AlertPreferences, TriggeredAlert } from "../lib/alertPreferences";

export function TriggeredAlertsBanner({ alerts }: { alerts: TriggeredAlert[] }) {
  const [dismissed, setDismissed] = useState<string[]>([]);
  const visible = alerts.filter((a) => !dismissed.includes(a.key));
  if (visible.length === 0) return null;

  return (
    <div className="px-5 mt-4 flex flex-col gap-2">
      {visible.map((a) => (
        <div
          key={a.key}
          className="glass-strong rounded-2xl p-3.5 flex items-start gap-2.5 border border-amber-400/25"
        >
          <Bell className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-sm flex-1">{a.message}</p>
          <button
            type="button"
            onClick={() => setDismissed((d) => [...d, a.key])}
            aria-label="Dispensar alerta"
            className="w-8 h-8 -m-1.5 shrink-0 rounded-full flex items-center justify-center text-white/65 hover:bg-white/10"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}

interface SettingsProps {
  prefs: AlertPreferences;
  onSave: (prefs: AlertPreferences) => void;
}

export function AlertPreferencesCard({ prefs, onSave }: SettingsProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(prefs);

  function field(
    label: string,
    key: keyof AlertPreferences,
    unit: string,
    placeholder: string,
  ) {
    return (
      <label className="flex items-center justify-between gap-3">
        <span className="text-xs text-white/70">{label}</span>
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            value={draft[key] ?? ""}
            placeholder={placeholder}
            onChange={(e) =>
              setDraft((d) => ({
                ...d,
                [key]: e.target.value === "" ? null : Number(e.target.value),
              }))
            }
            className="w-16 bg-black/25 rounded-lg px-2 py-1.5 text-sm text-right outline-none"
          />
          <span className="text-xs text-white/65">{unit}</span>
        </div>
      </label>
    );
  }

  return (
    <div className="px-5 mt-5">
      <div className="glass rounded-3xl p-4">
        <h2 className="m-0">
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className="w-full min-h-8 -my-1 flex items-center gap-2 rounded-lg text-left"
          >
            <Settings2 className="w-4 h-4 text-white/65 shrink-0" aria-hidden="true" />
            <span className="text-xs font-semibold text-white/65 uppercase tracking-wide flex-1">
              Alertas Personalizados
            </span>
            <ChevronDown
              className={`w-4 h-4 text-white/65 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
          </button>
        </h2>

        {open && (
          <div className="mt-3 flex flex-col gap-3 animate-fade-in">
            <p className="text-xs text-white/65 leading-relaxed">
              O app compara esses limites com a previsão da cidade aberta cada vez que carrega e avisa aqui na
              tela. Eles não viram notificação push.
            </p>
            {field("Avisar se chance de chuva ≥", "rainProbabilityThreshold", "%", "ex: 50")}
            {field("Avisar se índice UV ≥", "uvThreshold", "", "ex: 8")}
            {field("Avisar se sensação térmica ≥", "heatThreshold", "°C", "ex: 35")}
            {field("Avisar se temperatura ≤", "coldThreshold", "°C", "ex: 15")}
            <button
              type="button"
              onClick={() => onSave(draft)}
              className="bg-white text-slate-900 text-sm font-semibold rounded-xl py-2.5 mt-1"
            >
              Salvar preferências
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
