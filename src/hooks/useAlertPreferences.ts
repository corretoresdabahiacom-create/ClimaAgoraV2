import { useMemo } from "react";
import { db, doc, setDoc } from "../lib/firebase";
import {
  checkThresholds,
  DEFAULT_ALERT_PREFERENCES,
  type AlertPreferences,
} from "../lib/alertPreferences";
import type { WeatherData } from "../types";

function toNumberOrNull(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

// Preferências vêm do documento do usuário (useAuth, em tempo real) —
// sem leitura extra do banco.
export function useAlertPreferences(
  uid: string | null,
  weather: WeatherData | null,
  userData?: Record<string, any>,
) {
  const saved = userData?.alertPreferences;
  const savedKey = JSON.stringify(saved ?? null);
  const prefs: AlertPreferences = useMemo(
    () => ({ ...DEFAULT_ALERT_PREFERENCES, ...(saved && typeof saved === "object" ? saved : {}) }),
    [savedKey],
  );

  const triggered = useMemo(() => (weather ? checkThresholds(prefs, weather) : []), [prefs, weather]);

  async function savePreferences(newPrefs: AlertPreferences) {
    if (!uid) return;
    // Só números ou vazio — é o que as regras do banco aceitam.
    const clean: AlertPreferences = {
      rainProbabilityThreshold: toNumberOrNull(newPrefs.rainProbabilityThreshold),
      uvThreshold: toNumberOrNull(newPrefs.uvThreshold),
      heatThreshold: toNumberOrNull(newPrefs.heatThreshold),
      coldThreshold: toNumberOrNull(newPrefs.coldThreshold),
    };
    await setDoc(doc(db, "users", uid), { alertPreferences: clean }, { merge: true });
  }

  return { prefs, triggered, savePreferences };
}
