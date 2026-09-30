import { useCallback, useRef, useState } from "react";
import type { WeatherData, InmetAlert, GeocodeResult } from "../types";
import { apiFetch } from "../lib/api";
import { setCityToday } from "../lib/cityDate";

interface WeatherState {
  weather: WeatherData | null;
  alerts: InmetAlert[];
  alertsAvailable: boolean; // false = não foi possível consultar os alertas
  loading: boolean;
  error: string | null;
  locationSource: "gps" | "search" | null;
  forecastDays: number;
  needsLocationConsent: boolean;
  // Busca de cidade: opções para a pessoa escolher (null = nenhuma lista
  // aberta), busca em andamento e erro da busca (mostrado junto do campo,
  // sem apagar o clima que já está na tela).
  searchResults: GeocodeResult[] | null;
  searchBusy: boolean;
  searchError: string | null;
}

export function useWeather() {
  const [state, setState] = useState<WeatherState>({
    weather: null,
    alerts: [],
    alertsAvailable: true,
    loading: false,
    error: null,
    locationSource: null,
    forecastDays: 7,
    needsLocationConsent: true,
    searchResults: null,
    searchBusy: false,
    searchError: null,
  });
  const lastCoordsRef = useRef<{ lat: number; lon: number } | null>(null);
  const forecastDaysRef = useRef(7);

  const fetchByCoords = useCallback(
    async (lat: number, lon: number, source: "gps" | "search", days?: number) => {
      lastCoordsRef.current = { lat, lon };
      const effectiveDays = days ?? forecastDaysRef.current;
      forecastDaysRef.current = effectiveDays;
      setState((s) => ({ ...s, loading: true, error: null, forecastDays: effectiveDays }));
      try {
        const res = await apiFetch(`/api/weather?lat=${lat}&lon=${lon}&days=${effectiveDays}`);
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || `Erro ${res.status} ao buscar clima.`);
        }
        const weather: WeatherData = await res.json();
        setCityToday(weather.daily?.[0]?.date);

        // Alertas são buscados separadamente e nunca bloqueiam a tela de
        // clima principal. Se a consulta falhar, o card de alertas diz
        // que não foi possível verificar — nunca finge que não há alerta.
        let alerts: InmetAlert[] = [];
        let alertsAvailable = false;
        try {
          // UF + código IBGE já descobertos pelo /api/weather: o servidor
          // não precisa consultar o mapa de novo.
          const hint =
            weather.uf && weather.ibgeCode ? `&uf=${weather.uf}&ibge=${weather.ibgeCode}` : "";
          const alertsRes = await apiFetch(`/api/alerts?lat=${lat}&lon=${lon}${hint}`);
          if (alertsRes.ok) {
            const body = await alertsRes.json();
            alertsAvailable = body.available !== false;
            alerts = Array.isArray(body.alerts) ? body.alerts : [];
          }
        } catch {
          alertsAvailable = false;
        }

        setState((s) => ({
          ...s,
          weather,
          alerts,
          alertsAvailable,
          loading: false,
          error: null,
          locationSource: source,
          forecastDays: effectiveDays,
          needsLocationConsent: false,
          searchResults: null,
          searchBusy: false,
          searchError: null,
        }));
      } catch (err: any) {
        const message = err?.message || "Não foi possível carregar o clima.";
        setState((s) => ({
          ...s,
          loading: false,
          error: message,
          searchBusy: false,
          // Veio de uma busca: o erro aparece junto do campo de busca
          // (senão ficava invisível com o clima anterior na tela).
          searchError: source === "search" ? message : s.searchError,
        }));
      }
    },
    [],
  );

  // Busca: até 5 opções (Brasil primeiro). Uma só opção -> abre direto;
  // várias -> a pessoa escolhe (chooseSearchResult).
  const searchCity = useCallback(
    async (query: string) => {
      setState((s) => ({ ...s, searchBusy: true, searchError: null, searchResults: null }));
      try {
        const res = await apiFetch(`/api/geocode?q=${encodeURIComponent(query)}`);
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          setState((s) => ({
            ...s,
            searchBusy: false,
            searchError:
              res.status === 404 ? "Cidade não encontrada. Confira o nome ou use \"Cidade, UF\"." : body.error || "Não foi possível buscar agora.",
          }));
          return;
        }
        const results: GeocodeResult[] = Array.isArray(body.results) ? body.results : [body];
        if (results.length === 1) {
          await fetchByCoords(results[0].lat, results[0].lon, "search");
          return;
        }
        setState((s) => ({ ...s, searchBusy: false, searchResults: results }));
      } catch {
        setState((s) => ({ ...s, searchBusy: false, searchError: "Sem conexão para buscar a cidade." }));
      }
    },
    [fetchByCoords],
  );

  const chooseSearchResult = useCallback(
    (r: GeocodeResult) => {
      setState((s) => ({ ...s, searchResults: null, searchError: null }));
      fetchByCoords(r.lat, r.lon, "search");
    },
    [fetchByCoords],
  );

  const clearSearch = useCallback(() => {
    setState((s) => ({ ...s, searchResults: null, searchError: null, searchBusy: false }));
  }, []);

  const changeForecastDays = useCallback(
    (days: number) => {
      const coords = lastCoordsRef.current;
      if (!coords) return;
      fetchByCoords(coords.lat, coords.lon, state.locationSource ?? "search", days);
    },
    [fetchByCoords, state.locationSource],
  );

  // Mensagem específica por tipo de falha de geolocalização — "erro genérico"
  // não ajuda o usuário a saber se o problema é permissão bloqueada, GPS
  // indisponível, ou apenas demora. Cada código do GeolocationPositionError
  // tem uma causa e uma ação diferente.
  function geolocationErrorMessage(err: GeolocationPositionError): string {
    switch (err.code) {
      case err.PERMISSION_DENIED:
        return "Você bloqueou o acesso à localização para este site. Habilite a permissão de localização nas configurações do navegador (ícone de cadeado/informações do site na barra de endereço) e tente novamente, ou busque sua cidade manualmente.";
      case err.POSITION_UNAVAILABLE:
        return "Não foi possível determinar sua localização agora (sinal de GPS ou rede indisponível). Busque sua cidade manualmente.";
      case err.TIMEOUT:
        return "A busca pela sua localização demorou demais. Tente novamente ou busque sua cidade manualmente.";
      default:
        return "Não foi possível obter sua localização. Busque uma cidade para continuar.";
    }
  }

  const requestLocation = useCallback(() => {
    setState((s) => ({ ...s, needsLocationConsent: false, loading: true, error: null }));
    if (!navigator.geolocation) {
      setState((s) => ({
        ...s,
        loading: false,
        error:
          "Geolocalização não suportada neste navegador. Busque uma cidade manualmente.",
      }));
      return;
    }

    // Primeira tentativa: alta precisão (GPS real), ideal para celular.
    // Navegadores de computador (Chrome, Firefox, Edge, Opera, Brave) quase
    // sempre não têm chip de GPS e dependem só de rede Wi-Fi/IP — pedir alta
    // precisão nesses casos costuma falhar ou estourar o tempo limite.
    // Por isso, qualquer falha que NÃO seja permissão explicitamente negada
    // aciona automaticamente uma segunda tentativa mais tolerante (sem exigir
    // GPS, com prazo maior), em vez de desistir na primeira falha.
    navigator.geolocation.getCurrentPosition(
      (pos) => fetchByCoords(pos.coords.latitude, pos.coords.longitude, "gps"),
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setState((s) => ({ ...s, loading: false, error: geolocationErrorMessage(err) }));
          return;
        }
        navigator.geolocation.getCurrentPosition(
          (pos) => fetchByCoords(pos.coords.latitude, pos.coords.longitude, "gps"),
          (err2) => {
            setState((s) => ({ ...s, loading: false, error: geolocationErrorMessage(err2) }));
          },
          { timeout: 20000, maximumAge: 300000, enableHighAccuracy: false },
        );
      },
      { timeout: 8000, maximumAge: 300000, enableHighAccuracy: true },
    );
  }, [fetchByCoords]);

  const skipLocationConsent = useCallback(() => {
    setState((s) => ({
      ...s,
      needsLocationConsent: false,
      error: "Busque sua cidade para ver o clima.",
    }));
  }, []);

  return {
    ...state,
    searchCity,
    chooseSearchResult,
    clearSearch,
    refetch: fetchByCoords,
    changeForecastDays,
    requestLocation,
    skipLocationConsent,
  };
}
