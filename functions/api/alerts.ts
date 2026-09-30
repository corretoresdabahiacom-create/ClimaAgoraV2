// GET /api/alerts?lat=X&lon=Y[&uf=BA&ibge=2927408]
//
// Alertas oficiais do INMET para uma coordenada. A lógica (município pelo
// OpenStreetMap/IBGE, avisos da API do INMET com plano B) vive em
// functions/_shared/inmetAlerts.ts, a mesma usada pelo envio de push.
//
// Resposta: { available, alerts, via }. available=false quando nenhuma
// fonte respondeu — o app mostra "não foi possível verificar" em vez de
// fingir que não há alerta.

import { fetchInmetAlertsForCoords } from "../_shared/inmetAlerts";
import { locationFromHint } from "../_shared/location";

interface Env {}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  const lat = parseFloat(url.searchParams.get("lat") || "");
  const lon = parseFloat(url.searchParams.get("lon") || "");

  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return new Response(JSON.stringify({ error: "Parâmetros 'lat' e 'lon' inválidos." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // uf/ibge opcionais: o app manda o que o /api/weather já descobriu.
  const result = await fetchInmetAlertsForCoords(lat, lon, locationFromHint(url.searchParams));
  return new Response(JSON.stringify(result), {
    headers: {
      "Content-Type": "application/json",
      // Resultado indisponível não fica em cache: a próxima abertura tenta de novo.
      "Cache-Control": result.available ? "private, max-age=300" : "no-store",
    },
  });
};
