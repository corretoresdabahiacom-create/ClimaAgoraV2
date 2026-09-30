// GET /api/geocode?q=NomeDaCidade  (aceita também "Cidade, UF" ou
// "Cidade, Estado" / "Cidade, País")
//
// Fonte real: Open-Meteo Geocoding API. Devolve até 5 opções para a
// pessoa escolher, com as cidades do Brasil primeiro — antes vinha só o
// 1º resultado, e "Santa Maria" ou "Bom Jesus" caíam na cidade errada.
// Se nada for encontrado, 404 honesto — nunca uma coordenada inventada.

import { pickOptions } from "../_shared/geocodeOptions";

interface Env {}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": status === 200 ? "private, max-age=3600" : "no-store" },
  });
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  const q = (url.searchParams.get("q") || "").trim().slice(0, 100);

  if (!q) return jsonResponse({ error: "Parâmetro 'q' é obrigatório." }, 400);

  const [namePart, ...rest] = q.split(",");
  const name = namePart.trim();
  const filter = rest.join(",").trim() || null;
  if (name.length < 2) return jsonResponse({ error: "Digite pelo menos 2 letras do nome da cidade." }, 400);

  try {
    const geoUrl =
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}` +
      `&count=20&language=pt&format=json`;
    const res = await fetch(geoUrl, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) {
      return jsonResponse({ error: "Serviço de busca de cidades indisponível no momento." }, 503);
    }
    const data: any = await res.json();
    const results = pickOptions(data?.results, name, filter);

    if (results.length === 0) {
      return jsonResponse({ error: `Cidade "${q}" não encontrada.` }, 404);
    }

    // Os campos do 1º resultado continuam no topo para versões antigas do
    // app (que ainda estejam abertas no celular de alguém) não quebrarem.
    return jsonResponse({ ...results[0], results });
  } catch {
    return jsonResponse({ error: "Falha de conexão com o serviço de busca de cidades." }, 503);
  }
};
