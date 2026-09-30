// Limpeza e filtro das notícias do NewsData.io (usado por /api/news).
import { normalizeName } from "./brazilStates";

const MAX_ITEMS = 8;

export interface NewsOut {
  title: string;
  link: string;
  source: string;
  publishedAt: string;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

// Texto limpo: entidades HTML e "Ã©"-style (UTF-8 lido como Latin-1).
export function cleanText(raw: unknown): string {
  let s = typeof raw === "string" ? raw : "";
  s = s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m);
  if (/Ã[\u0080-¿]|Â[\u0080-¿]/.test(s)) {
    try {
      const bytes = Uint8Array.from([...s].map((c) => c.charCodeAt(0) & 0xff));
      const fixed = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes);
      if (!/�/.test(fixed)) s = fixed;
    } catch {
      // não era esse o problema: deixa como veio
    }
  }
  return s.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
}

export function mentions(item: any, city: string): boolean {
  const target = normalizeName(city);
  if (target.length < 3) return true;
  const text = normalizeName(`${cleanText(item?.title)} ${cleanText(item?.description)}`);
  return new RegExp(`(^|[^a-z0-9])${target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(text);
}

export function toNews(items: any[]): NewsOut[] {
  const seen = new Set<string>();
  const out: NewsOut[] = [];
  for (const item of items) {
    const title = cleanText(item?.title);
    const link = typeof item?.link === "string" && /^https?:\/\//.test(item.link) ? item.link : "";
    if (!title || !link) continue;
    const key = normalizeName(title);
    if (seen.has(key)) continue;
    seen.add(key);
    const parsed = item.pubDate ? Date.parse(String(item.pubDate).replace(" ", "T") + "Z") : NaN;
    out.push({
      title,
      link,
      source: cleanText(item.source_name || item.source_id) || "Fonte desconhecida",
      publishedAt: Number.isNaN(parsed) ? new Date().toISOString() : new Date(parsed).toISOString(),
    });
    if (out.length === MAX_ITEMS) break;
  }
  return out;
}

