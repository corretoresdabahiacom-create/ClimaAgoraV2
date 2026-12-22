import { Sun, CloudSun, Cloud, CloudFog, CloudDrizzle, CloudRain, CloudSnow, CloudRainWind, CloudLightning } from "lucide-react";

const ICONS: Record<string, typeof Sun> = {
  Sun, CloudSun, Cloud, CloudFog, CloudDrizzle, CloudRain, CloudSnow, CloudRainWind, CloudLightning,
};

// Ícone do tempo pelo nome que vem de getWeatherCodeInfo (anima via index.css).
export function WeatherIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? Cloud;
  return <Icon className={className} strokeWidth={1.5} aria-hidden="true" />;
}
