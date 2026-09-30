import { useId } from "react";
import { Sun, CloudSun, Cloud, CloudFog, CloudDrizzle, CloudRain, CloudSnow, CloudRainWind, CloudLightning, Moon } from "lucide-react";
import type { HourlyPoint } from "../types";
import { getWeatherCodeInfo } from "../lib/weatherCodes";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Sun,
  CloudSun,
  Cloud,
  CloudFog,
  CloudDrizzle,
  CloudRain,
  CloudSnow,
  CloudRainWind,
  CloudLightning,
  Moon,
};

export function HourlyForecast({ hourly }: { hourly: HourlyPoint[] }) {
  const titleId = useId();
  if (!hourly.length) return null;

  return (
    <div className="px-5 mt-5">
      <div className="glass rounded-3xl p-4">
        <h2 id={titleId} className="text-xs font-semibold text-white/65 uppercase tracking-wide mb-3">
          Previsão horária
        </h2>
        {/* Lista que rola para o lado: recebe foco pelo Tab e rola com as
            setas do teclado (antes só dava para rolar com o dedo ou o mouse). */}
        <div
          role="region"
          aria-labelledby={titleId}
          tabIndex={0}
          className="overflow-x-auto scroll-snap-x pb-1 rounded-xl"
        >
          <ul className="flex gap-4">
            {hourly.slice(0, 24).map((h, i) => {
              const info = getWeatherCodeInfo(h.weatherCode);
              const Icon = ICONS[info.icon] ?? Cloud;
              const date = new Date(h.time);
              const label = i === 0 ? "Agora" : date.toLocaleTimeString("pt-BR", { hour: "2-digit" });
              return (
                <li key={h.time} className="snap-item flex flex-col items-center gap-1.5 min-w-[52px]">
                  <span className="text-xs text-white/65">{label}</span>
                  <Icon className="w-5 h-5 my-1" aria-hidden="true" />
                  <span className="sr-only">{info.label},</span>
                  <span className="text-sm font-semibold">{Math.round(h.temp)}°</span>
                  <span className="text-xs text-sky-300">
                    <span className="sr-only">chance de chuva </span>
                    {h.precipitationProbability != null ? `${Math.round(h.precipitationProbability)}%` : "—"}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
