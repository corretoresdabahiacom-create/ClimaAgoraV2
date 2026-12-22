import { useEffect, useState } from "react";
import { Loader2, MapPinOff, ShieldCheck, LogOut, HelpCircle, X, UserRound, Link2 } from "lucide-react";
import { useWeather } from "../hooks/useWeather";
import { useStreak } from "../hooks/useStreak";
import { useAchievements } from "../hooks/useAchievements";
import { useFavoriteCities } from "../hooks/useFavoriteCities";
import { useAlertPreferences } from "../hooks/useAlertPreferences";
import { usePushNotifications } from "../hooks/usePushNotifications";
import { FavoriteCitiesBar } from "./FavoriteCitiesBar";
import { AlertPreferencesCard, TriggeredAlertsBanner } from "./AlertPreferences";
import { PushNotificationCard } from "./PushNotificationCard";
import { PushDisabledReminder, PushInvite } from "./PushDisabledReminder";
import { WeatherHero } from "./WeatherHero";
import { InmetSatelliteCard } from "./InmetSatelliteCard";
import { HourlyForecast } from "./HourlyForecast";
import { DailyForecast } from "./DailyForecast";
import { AlertsPanel } from "./AlertsPanel";
import { AdCarousel } from "./AdCarousel";
import { UvIndexCard } from "./UvIndexCard";
import { MoonPhaseCard } from "./MoonPhaseCard";
import { SeasonCard } from "./SeasonCard";
import { ForecastPeriodSelector } from "./ForecastPeriodSelector";
import { NewsPanel } from "./NewsPanel";
import { AirQualityCard } from "./AirQualityCard";
import { SunArcCard } from "./SunArcCard";
import { WindCompassCard } from "./WindCompassCard";
import { TideCard } from "./TideCard";
import { OnThisDayCard } from "./OnThisDayCard";
import { PeriodComparison, type ComparisonMetric } from "./PeriodComparison";
import { CustomPeriodExplorer } from "./CustomPeriodExplorer";
import { HealthAlertsCard } from "./HealthAlertsCard";
import { WeatherDetailsGrid } from "./WeatherDetailsGrid";
import { BroadcastBanner } from "./BroadcastBanner";
import { LocationConsentScreen } from "./LocationConsentScreen";
import { StreakBadge } from "./StreakBadge";
import { AchievementToast } from "./AchievementToast";
import { ThemeToggle } from "./ThemeToggle";
import { HelpGuideModal } from "./HelpGuideModal";
import { useTheme } from "../hooks/useTheme";
import { getWeatherCodeInfo } from "../lib/weatherCodes";
import { CitySearchResults } from "./CitySearchResults";
import { SourcesFooter } from "./SourcesFooter";
import { AccountModal } from "./AccountModal";
import { LinkModal } from "./LinkModal";
import { signOut } from "../lib/firebase";
import type { AppUser } from "../types";

interface Props {
  user: AppUser;
  onOpenAdmin: () => void;
}

export function HomeScreen({ user, onOpenAdmin }: Props) {
  const {
    weather,
    alerts,
    alertsAvailable,
    loading,
    error,
    searchCity,
    chooseSearchResult,
    clearSearch,
    searchBusy,
    searchResults,
    searchError,
    refetch,
    forecastDays,
    changeForecastDays,
    needsLocationConsent,
    requestLocation,
    skipLocationConsent,
  } = useWeather();

  // Todos leem o MESMO documento do usuário (user.data), já carregado e
  // mantido em tempo real pelo useAuth — nenhuma leitura extra do banco.
  const { favorites, addFavorite, removeFavorite, attachIbgeCode, maxFavorites } = useFavoriteCities(
    user.uid,
    user.data,
  );

  // Favorito antigo sem o código IBGE: completa quando a cidade dele é
  // aberta (o envio de alertas usa esse código).
  useEffect(() => {
    if (weather?.ibgeCode) attachIbgeCode(weather.lat, weather.lon, weather.ibgeCode);
  }, [weather?.lat, weather?.lon, weather?.ibgeCode, attachIbgeCode]);
  const { prefs: alertPrefs, triggered: triggeredAlerts, savePreferences } = useAlertPreferences(
    weather ? user.uid : null,
    weather,
    user.data,
  );
  const {
    status: pushStatus,
    disabledByUser: pushDisabledByUser,
    remindDisabled: remindPushDisabled,
    enable: enablePush,
    disable: disablePush,
  } = usePushNotifications(
    user.uid,
    user.data,
  );

  const codeInfo = weather ? getWeatherCodeInfo(weather.weatherCode) : null;
  const { theme, setTheme } = useTheme();
  const [showHelp, setShowHelp] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const [showLink, setShowLink] = useState(false);
  // Comparação de períodos aberta a partir dos cards de UV / Qualidade do
  // Ar (que ficam lado a lado, em meia largura): o painel abre embaixo
  // dos dois, na largura inteira, para os gráficos caberem.
  const [compareMetric, setCompareMetric] = useState<"uv" | "aqi" | null>(null);
  // Card "Comparar períodos": aberto pelo próprio título ou pelo botão
  // "Comparar outras datas" de "Neste dia", que também rola até ele.
  const [periodsOpen, setPeriodsOpen] = useState(false);
  const openPeriods = () => {
    setPeriodsOpen(true);
    requestAnimationFrame(() => {
      const card = document.getElementById("comparar-periodos");
      const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      card?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
      card?.querySelector<HTMLElement>("button[aria-expanded]")?.focus({ preventScroll: true });
    });
  };
  const toggleCompare = (m: "uv" | "aqi") => setCompareMetric((cur) => (cur === m ? null : m));

  const streak = useStreak(weather ? user.uid : null, user.data);
  const { justUnlocked, dismissJustUnlocked } = useAchievements(
    weather ? user.uid : null,
    weather,
    streak?.currentStreak ?? 0,
    user.data,
  );

  return (
    <div className="relative min-h-dvh flex flex-col" style={{ background: "var(--bg)" }}>
      <AchievementToast achievementId={justUnlocked} onDismiss={dismissJustUnlocked} />
      {showHelp && <HelpGuideModal onClose={() => setShowHelp(false)} />}
      {showLink && <LinkModal onClose={() => setShowLink(false)} />}
      {showAccount && <AccountModal isAdmin={user.role === "admin"} onClose={() => setShowAccount(false)} />}
      <div className="w-full max-w-md sm:max-w-2xl md:max-w-4xl mx-auto flex flex-col flex-1 pb-6">
        <div
          className="relative flex items-center justify-between gap-1.5 flex-wrap px-6 shrink-0"
          style={{ paddingTop: "max(5rem, env(safe-area-inset-top))" }}
        >
          <span className="text-base sm:text-lg font-bold tracking-tight text-[var(--text-primary)] shrink-0">
            ClimaAgora
          </span>
          <div className="flex items-center gap-1 sm:gap-2.5 flex-wrap justify-end">
            <ThemeToggle theme={theme} onChange={setTheme} />
            <button
              onClick={() => setShowHelp(true)}
              className="glass rounded-full p-1.5 sm:p-2.5 shrink-0"
              aria-label="Como funciona cada card"
            >
              <HelpCircle className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
            </button>
            {streak && <StreakBadge streak={streak.currentStreak} />}
            {user.role === "admin" && (
              <button
                onClick={onOpenAdmin}
                className="glass rounded-full p-1.5 sm:p-2.5 shrink-0"
                aria-label="Painel administrativo"
              >
                <ShieldCheck className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
              </button>
            )}
            <button
              onClick={() => setShowLink(true)}
              className="glass rounded-full p-1.5 sm:p-2.5 shrink-0"
              aria-label="Link de cadastro"
            >
              <Link2 className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
            </button>
            <button
              onClick={() => setShowAccount(true)}
              className="glass rounded-full p-1.5 sm:p-2.5 shrink-0"
              aria-label="Minha conta"
            >
              <UserRound className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
            </button>
            <button onClick={() => signOut()} className="glass rounded-full p-1.5 sm:p-2.5 shrink-0" aria-label="Sair">
              <LogOut className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
            </button>
          </div>
        </div>

        {weather && <BroadcastBanner uid={user.uid} />}
        {weather && remindPushDisabled && <PushDisabledReminder onReactivate={enablePush} />}
        {weather && !pushDisabledByUser && (pushStatus === "default" || pushStatus === "disabled") && (
          <PushInvite onEnable={enablePush} />
        )}

        {weather && (
          <FavoriteCitiesBar
            favorites={favorites}
            currentWeather={weather}
            maxFavorites={maxFavorites}
            onSelect={(lat, lon) => refetch(lat, lon, "search")}
            onAddCurrent={() =>
              addFavorite({
                name: weather.city || "Local",
                state: weather.state,
                lat: weather.lat,
                lon: weather.lon,
                ...(weather.ibgeCode ? { ibgeCode: weather.ibgeCode } : {}),
              })
            }
            onRemove={removeFavorite}
          />
        )}

      {needsLocationConsent && (
        <LocationConsentScreen onAllow={requestLocation} onSkip={skipLocationConsent} />
      )}

      {!needsLocationConsent && loading && (
        <div className="relative flex flex-1 flex-col items-center justify-center gap-3 text-white/60">
          <img src="/loading.svg" alt="" className="w-28 h-28" />
          <p className="text-sm">{weather ? "Carregando o clima..." : "Localizando você..."}</p>
        </div>
      )}

      {!loading && error && !weather && (
        <div className="relative flex flex-1 flex-col items-center justify-center gap-3 px-8 text-center">
          <MapPinOff className="w-8 h-8 text-white/65" />
          <p className="text-sm text-white/70">{error}</p>
          <SearchOnlyBar onSearch={searchCity} busy={searchBusy} />
          <div className="w-full max-w-xs text-left">
            <CitySearchResults results={searchResults} error={searchError} onChoose={chooseSearchResult} onClose={clearSearch} />
          </div>
          <div className="w-full max-w-md text-left">
            <SourcesFooter />
          </div>
        </div>
      )}

      {weather && (
        <div className="cards relative animate-fade-in">
          <WeatherHero
            weather={weather}
            onSearch={searchCity}
            isAdmin={user.role === "admin"}
            searchBusy={searchBusy}
            searchResults={searchResults}
            searchError={searchError}
            onChooseResult={chooseSearchResult}
            onCancelSearch={clearSearch}
          />
          <WeatherDetailsGrid
            precipitation={weather.precipitation}
            visibility={weather.visibility}
            humidity={weather.humidity}
            pressure={weather.pressure}
            feelsLike={weather.feelsLike}
          />
          <HourlyForecast hourly={weather.hourly} />
          <InmetSatelliteCard />
          <OnThisDayCard lat={weather.lat} lon={weather.lon} onCompare={openPeriods} />
          <AlertsPanel alerts={alerts} available={alertsAvailable} />
          <TriggeredAlertsBanner alerts={triggeredAlerts} />
          <SunArcCard sunrise={weather.sunrise} sunset={weather.sunset} lat={weather.lat} lon={weather.lon} />
          <div className="grid grid-cols-2 gap-3 px-5 mt-5">
            <div className="col-span-1">
              <UvIndexCard
                uvIndex={weather.uvIndex}
                onCompare={() => toggleCompare("uv")}
                comparing={compareMetric === "uv"}
              />
            </div>
            <div className="col-span-1">
              <AirQualityCard
                airQuality={weather.airQuality}
                onCompare={() => toggleCompare("aqi")}
                comparing={compareMetric === "aqi"}
              />
            </div>
          </div>
          {compareMetric && (
            <div className="px-5 mt-3">
              <div className="glass rounded-3xl p-4 animate-fade-in">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-white/60 uppercase tracking-wide">
                    {compareMetric === "uv" ? "Comparar Índice UV" : "Comparar Qualidade do Ar"}
                  </p>
                  <button
                    onClick={() => setCompareMetric(null)}
                    className="w-8 h-8 -m-1.5 rounded-full flex items-center justify-center text-white/60 hover:bg-white/10"
                    aria-label="Fechar comparação"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <PeriodComparison
                  key={compareMetric}
                  metric={compareMetric as ComparisonMetric}
                  lat={weather.lat}
                  lon={weather.lon}
                  isAdmin={user.role === "admin"}
                />
              </div>
            </div>
          )}
          <WindCompassCard windSpeed={weather.windSpeed} windDirection={weather.windDirection} />
          <HealthAlertsCard
            lat={weather.lat}
            lon={weather.lon}
            uf={weather.uf}
            ibgeCode={weather.ibgeCode}
            city={weather.city}
          />
          <ForecastPeriodSelector value={forecastDays} onChange={changeForecastDays} />
          <DailyForecast daily={weather.daily} isAdmin={user.role === "admin"} />
          <SeasonCard />
          <CustomPeriodExplorer
            lat={weather.lat}
            lon={weather.lon}
            isAdmin={user.role === "admin"}
            expanded={periodsOpen}
            onToggle={() => setPeriodsOpen((o) => !o)}
          />
          <MoonPhaseCard southern={weather.lat < 0} />
          <TideCard lat={weather.lat} lon={weather.lon} />
          <AlertPreferencesCard prefs={alertPrefs} onSave={savePreferences} />
          <PushNotificationCard
            status={pushStatus}
            disabledByUser={pushDisabledByUser}
            favoritesCount={favorites.length}
            onEnable={enablePush}
            onDisable={disablePush}
          />
          <NewsPanel city={weather.city} state={weather.state} />
          <AdCarousel />
          <SourcesFooter />
        </div>
      )}
      </div>
    </div>
  );
}

function SearchOnlyBar({ onSearch, busy }: { onSearch: (q: string) => void; busy?: boolean }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const input = (e.target as HTMLFormElement).elements.namedItem(
          "city",
        ) as HTMLInputElement;
        if (input.value.trim() && !busy) onSearch(input.value.trim());
      }}
      className="glass rounded-2xl flex items-center gap-2 pl-4 pr-1.5 py-1.5 mt-2 w-full max-w-xs"
    >
      <input
        name="city"
        placeholder="Buscar cidade"
        className="bg-transparent outline-none text-sm flex-1 py-1.5 placeholder:text-white/65"
      />
      <button
        type="submit"
        disabled={busy}
        className="bg-white text-slate-900 text-xs font-semibold rounded-xl px-3.5 py-2 shrink-0 min-w-[44px] flex justify-center"
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-label="Buscando" /> : "Ir"}
      </button>
    </form>
  );
}
