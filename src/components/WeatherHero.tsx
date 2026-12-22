import { Search, RefreshCw, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { WeatherData, GeocodeResult } from "../types";
import { CitySearchResults } from "./CitySearchResults";
import { getWeatherCodeInfo } from "../lib/weatherCodes";
import { TemperatureTrend } from "./TemperatureTrend";
import { WeatherEffectLayer } from "./WeatherEffectLayer";
import { WeatherIcon } from "./WeatherIcon";

interface Props {
  weather: WeatherData;
  onSearch: (query: string) => void;
  isAdmin?: boolean;
  searchBusy?: boolean;
  searchResults?: GeocodeResult[] | null;
  searchError?: string | null;
  onChooseResult?: (r: GeocodeResult) => void;
  onCancelSearch?: () => void;
}

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const min = Math.round(diffMs / 60000);
  if (min < 1) return "agora mesmo";
  if (min === 1) return "há 1 minuto";
  if (min < 60) return `há ${min} minutos`;
  const h = Math.round(min / 60);
  return h === 1 ? "há 1 hora" : `há ${h} horas`;
}

export function WeatherHero({
  weather,
  onSearch,
  isAdmin,
  searchBusy = false,
  searchResults = null,
  searchError = null,
  onChooseResult,
  onCancelSearch,
}: Props) {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);

  // Chegou clima novo (cidade escolhida na busca): fecha a busca.
  useEffect(() => {
    setSearching(false);
    setQuery("");
  }, [weather.fetchedAt]);
  const info = getWeatherCodeInfo(weather.weatherCode);
  const todaySource = weather.daily[0]?.source;
  const sourceLabel = todaySource === "inmet" ? "INMET + Open-Meteo" : "Open-Meteo";

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim() || searchBusy) return;
    // O campo fica aberto até a pessoa escolher uma das opções (ou até o
    // clima da cidade chegar, quando só há uma).
    onSearch(query.trim());
  }

  function cancel() {
    setSearching(false);
    setQuery("");
    onCancelSearch?.();
  }

  return (
    <div className="px-5 pt-4">
      {searching ? (
        <form onSubmit={handleSubmit} className="animate-fade-in mb-4">
          <div className="glass rounded-2xl flex items-center gap-2 pl-4 pr-1.5 py-2">
            <Search className="w-5 h-5 text-[var(--text-secondary)] shrink-0" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar cidade (ex: Salvador, BA)"
              className="bg-transparent outline-none text-base flex-1 py-2 placeholder:text-[var(--text-faint)]"
            />
            <button
              type="submit"
              disabled={searchBusy}
              className="bg-[var(--clay)] text-white text-sm font-semibold rounded-xl px-4 py-2.5 shrink-0 min-w-[52px] flex justify-center"
            >
              {searchBusy ? <Loader2 className="w-4 h-4 animate-spin" aria-label="Buscando" /> : "Ir"}
            </button>
          </div>
          <CitySearchResults
            results={searchResults}
            error={searchError}
            onChoose={(r) => onChooseResult?.(r)}
            onClose={cancel}
          />
          {!searchResults && (
            <button type="button" onClick={cancel} className="text-xs text-[var(--text-secondary)] mt-2 px-1 py-1">
              Cancelar
            </button>
          )}
        </form>
      ) : (
        <button
          onClick={() => setSearching(true)}
          className="glass flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)] mb-4 rounded-full px-4 py-2.5 min-h-[44px]"
        >
          <Search className="w-4 h-4 shrink-0" />
          Buscar outra cidade
        </button>
      )}

      <div className="glass rounded-[20px] p-5 relative overflow-hidden">
        {/* Céu animado atrás dos dados, fraco para não atrapalhar a leitura. */}
        <div className="absolute inset-0 opacity-35 pointer-events-none">
          <WeatherEffectLayer effect={info.effect} isDay={weather.isDay} sunrise={weather.sunrise} sunset={weather.sunset} />
        </div>
        <div className="relative z-10">
        <div className="flex items-center gap-1.5 text-[13px] text-[var(--text-secondary)] font-medium">
          <span className="w-[5px] h-[5px] rounded-full bg-[var(--sage)]" />
          {weather.city ? `${weather.city}${weather.state ? `, ${weather.state}` : ""}` : "Sua localização"}
        </div>

        <div className="flex justify-between items-start mt-2.5">
          <div className="text-[58px] font-bold leading-none tracking-tight">
            {Math.round(weather.temp)}
            <span className="text-[26px] font-medium text-[var(--text-secondary)]">°C</span>
          </div>
          <WeatherIcon name={info.icon} className="w-14 h-14 mt-1 text-sky-300" />
          <div className="text-right pt-2">
            <div className="text-sm font-semibold">{info.label}</div>
            <div className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
              Máx {Math.round(weather.tempMax)}° · Mín {Math.round(weather.tempMin)}°
              <br />
              Sensação {Math.round(weather.feelsLike)}°
            </div>
          </div>
        </div>

        <TemperatureTrend hourly={weather.hourly} />

        <div className="flex items-center gap-1 text-xs text-[var(--text-faint)] mt-3">
          <RefreshCw className="w-3 h-3" />
          Atualizado {timeAgo(weather.fetchedAt)} · {sourceLabel}
        </div>
        </div>
      </div>
    </div>
  );
}
