// GET /api/news?city=NomeDaCidade&state=Estado
//
// Fonte real: NewsData.io — API de notícias construída para consumo
// programático (diferente do Google News RSS, que bloqueava consistente-
// mente com erro 503 quando acessado a partir da infraestrutura do
// Cloudflare — confirmado com teste ao vivo, não é mais usado).
// NewsData.io é uma das poucas APIs de notícia gratuitas que permite
// uso comercial no plano free (200 créditos/dia), diferente da maioria
// dos concorrentes que restringem free tier a uso não-comercial.
//
// Requer chave de API gratuita (NEWSDATA_API_KEY), configurada como
// variável de ambiente no Cloudflare — ver README para instruções de
// cadastro.
//
// Economia da cota (200/dia): o resultado de cada cidade fica 30 min no
// cache da Cloudflare, o MESMO para todos os usuários daquela cidade —
// antes cada abertura do app gastava de 1 a 4 créditos.
// Qualidade: no nível "cidade" só entram notícias que citam a cidade no
// título ou na descrição (antes vinha qualquer notícia de clima), sem
// repetidas, e com o texto limpo (&amp;, &#39; e acentos quebrados).

import { normalizeName } from "../_shared/brazilStates";
import { mentions, toNews, type NewsOut } from "../_shared/newsText";

interface Env {
  NEWSDATA_API_KEY: string;
}

type Scope = "city" | "region" | "country";

const CACHE_SECONDS = 30 * 60;
const CACHE_PREFIX = "https://cache.climaagora.internal/news/";

async function fetchNewsData(apiKey: string, query: string): Promise<any[]> {
  const url =
    `https://newsdata.io/api/1/latest?apikey=${apiKey}&q=${encodeURIComponent(query)}` +
    `&country=br&language=pt`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return [];
    const data: any = await res.json();
    return Array.isArray(data?.results) ? data.results : [];
  } catch {
    return [];
  }
}

async function findNews(apiKey: string, city: string, state: string): Promise<{ news: NewsOut[]; scope: Scope }> {
  // Nível 1: previsão do tempo da cidade — só as que citam a cidade.
  let items = (await fetchNewsData(apiKey, `previsão do tempo ${city}`)).filter((i) => mentions(i, city));
  if (items.length) return { news: toNews(items), scope: "city" };

  // Nível 2: clima na cidade/estado — também precisa citar a cidade.
  items = (await fetchNewsData(apiKey, `clima ${city} ${state}`.trim())).filter((i) => mentions(i, city));
  if (items.length) return { news: toNews(items), scope: "city" };

  // Nível 3: clima no estado inteiro.
  if (state) {
    items = await fetchNewsData(apiKey, `clima tempo ${state}`);
    if (items.length) return { news: toNews(items), scope: "region" };
  }

  // Nível 4: clima no Brasil, última tentativa antes de admitir vazio.
  items = await fetchNewsData(apiKey, "previsão do tempo Brasil");
  return { news: toNews(items), scope: "country" };
}

const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json", "Cache-Control": `private, max-age=${CACHE_SECONDS}` },
  });

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  const city = (url.searchParams.get("city") || "").trim().slice(0, 80);
  const state = (url.searchParams.get("state") || "").trim().slice(0, 40);

  if (!city || !context.env.NEWSDATA_API_KEY) return json({ news: [], scope: "city" });

  const cache = (globalThis as any).caches?.default as Cache | undefined;
  const cacheKey = new Request(
    `${CACHE_PREFIX}${encodeURIComponent(normalizeName(state))}/${encodeURIComponent(normalizeName(city))}`,
  );
  if (cache) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) return json(await hit.json());
    } catch {
      // cache é só economia
    }
  }

  const result = await findNews(context.env.NEWSDATA_API_KEY, city, state);
  if (cache) {
    context.waitUntil(
      cache
        .put(
          cacheKey,
          new Response(JSON.stringify(result), {
            headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${CACHE_SECONDS}` },
          }),
        )
        .catch(() => {}),
    );
  }
  return json(result);
};
