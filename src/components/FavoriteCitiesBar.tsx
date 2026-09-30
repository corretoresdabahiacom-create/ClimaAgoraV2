import { useState } from "react";
import { Star, X, Plus, Check } from "lucide-react";
import type { FavoriteCity, WeatherData } from "../types";

interface Props {
  favorites: FavoriteCity[];
  currentWeather: WeatherData | null;
  maxFavorites: number;
  onSelect: (lat: number, lon: number) => void;
  onAddCurrent: () => Promise<{ ok: boolean; reason?: string }>;
  onRemove: (id: string) => void;
}

export function FavoriteCitiesBar({
  favorites,
  currentWeather,
  maxFavorites,
  onSelect,
  onAddCurrent,
  onRemove,
}: Props) {
  const [feedback, setFeedback] = useState<string | null>(null);

  const isCurrentSaved =
    !!currentWeather &&
    favorites.some(
      (f) => Math.abs(f.lat - currentWeather.lat) < 0.01 && Math.abs(f.lon - currentWeather.lon) < 0.01,
    );

  async function handleAdd() {
    const result = await onAddCurrent();
    if (!result.ok) {
      const messages: Record<string, string> = {
        limit_reached: `Máximo de ${maxFavorites} cidades salvas.`,
        already_saved: "Essa cidade já está salva.",
        not_logged_in: "Faça login para salvar cidades.",
      };
      setFeedback(messages[result.reason || ""] || "Não foi possível salvar.");
      setTimeout(() => setFeedback(null), 2500);
    }
  }

  if (favorites.length === 0 && !currentWeather) return null;

  return (
    <div className="px-5 mt-3">
      <div className="flex gap-2 overflow-x-auto scroll-snap-x pb-1">
        {favorites.map((f) => {
          const isActive =
            !!currentWeather &&
            Math.abs(f.lat - currentWeather.lat) < 0.01 &&
            Math.abs(f.lon - currentWeather.lon) < 0.01;
          return (
            // Cada cidade: tocar no nome abre; o "×" ao lado remove. Antes o
            // "×" só aparecia com o mouse por cima (sumia no celular e no
            // teclado) e tinha 16 px.
            <div
              key={f.id}
              className={`snap-item shrink-0 flex items-center rounded-full transition ${
                isActive ? "bg-white/20 text-white" : "glass text-white/75"
              }`}
            >
              <button
                type="button"
                onClick={() => onSelect(f.lat, f.lon)}
                aria-current={isActive ? "true" : undefined}
                className="rounded-full pl-3.5 pr-1.5 py-1.5 text-xs font-semibold flex items-center gap-1.5"
              >
                <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                {f.name}
              </button>
              <button
                type="button"
                onClick={() => onRemove(f.id)}
                aria-label={`Remover ${f.name} dos favoritos`}
                className="w-6 h-6 mr-1 rounded-full flex items-center justify-center opacity-70 hover:opacity-100 hover:bg-white/10"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        })}

        {currentWeather && (
          <button
            type="button"
            onClick={handleAdd}
            disabled={isCurrentSaved}
            className="snap-item shrink-0 glass rounded-full px-3.5 py-1.5 text-xs font-semibold flex items-center gap-1.5 text-white/75 disabled:text-white/65"
          >
            {isCurrentSaved ? <Check className="w-3 h-3" aria-hidden="true" /> : <Plus className="w-3 h-3" aria-hidden="true" />}
            {isCurrentSaved ? "Cidade salva" : "Salvar cidade"}
          </button>
        )}
      </div>
      {feedback && (
        <p role="status" className="text-xs text-amber-300 mt-1.5 px-1">
          {feedback}
        </p>
      )}
    </div>
  );
}
