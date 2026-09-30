import { MapPin, X } from "lucide-react";
import type { GeocodeResult } from "../types";

// Lista de opções da busca de cidade (até 5, Brasil primeiro). Aparece
// logo abaixo do campo de busca quando o nome bate com mais de uma cidade.
export function CitySearchResults({
  results,
  error,
  onChoose,
  onClose,
}: {
  results: GeocodeResult[] | null;
  error: string | null;
  onChoose: (r: GeocodeResult) => void;
  onClose: () => void;
}) {
  if (error) {
    return (
      <p role="alert" className="text-xs text-amber-200 bg-amber-500/10 rounded-xl px-3 py-2 mt-2">
        {error}
      </p>
    );
  }
  if (!results || results.length === 0) return null;
  return (
    <div className="glass rounded-2xl mt-2 p-1.5 animate-fade-in" role="list" aria-label="Cidades encontradas">
      <div className="flex items-center justify-between px-2.5 pt-1 pb-1.5">
        <p className="text-xs text-[var(--text-secondary)]">Qual destas?</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar opções"
          className="rounded-full p-1.5 -m-1 text-[var(--text-secondary)]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      {results.map((r) => {
        const region = r.countryCode === "BR" ? r.uf || r.state : [r.state, r.country].filter(Boolean).join(", ");
        return (
          <button
            key={`${r.lat},${r.lon}`}
            type="button"
            role="listitem"
            onClick={() => onChoose(r)}
            className="w-full flex items-center gap-2.5 text-left rounded-xl px-2.5 py-2.5 min-h-[44px] hover:bg-white/10 focus-visible:bg-white/10"
          >
            <MapPin className="w-4 h-4 shrink-0 text-[var(--text-secondary)]" />
            <span className="text-sm font-medium">{r.city}</span>
            {region && <span className="text-xs text-[var(--text-secondary)] truncate">{region}</span>}
          </button>
        );
      })}
    </div>
  );
}
