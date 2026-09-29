import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { CloudRain, Loader2, LocateFixed, Pause, Play } from "lucide-react";
import { InfoButton } from "./InfoButton";

// Mapa de chuva real.
//
// Fonte: RainViewer (api.rainviewer.com) — mosaico público, gratuito e
// sem chave, que combina radares meteorológicos reais de várias redes
// (incluindo cobertura no Brasil). Não é a rede de ESTAÇÕES do INMET nem
// o visualizador oficial do INMET, e o card diz isso (no "i").
// Se a API não responder, o card mostra "indisponível" — nunca desenha
// um radar falso.
//
// O que foi conferido na API real (29/09/2026) e guiou esta versão:
// - Só o esquema de cor "Universal Blue" (id 2) é servido: pedir outro
//   (antes pedíamos o 4) devolve exatamente a mesma imagem.
// - Blocos de 512px existem e têm o dobro de resolução dos de 256px.
// - Acima do zoom 7 o RainViewer não manda chuva: manda um bloco escuro
//   com aviso. Por isso a camada de chuva nunca pede zoom maior que 7.
// - São 13 quadros (últimas 2 horas, de 10 em 10 minutos); hoje não há
//   quadros de previsão ("nowcast" vem vazio) — se voltarem, são
//   marcados como "previsão".
//
// Animação: cada horário vira uma camada própria, carregada antes de
// tocar. Trocar de horário é só mudar a opacidade (com transição CSS),
// então a chuva "desliza" de um quadro para o outro em vez de piscar
// enquanto baixa blocos novos.

interface RainViewerFrame {
  time: number;
  path: string;
}

const RADAR_OPACITY = 0.8;
const FRAME_MS = 550;
const LAST_FRAME_HOLD_MS = 1600;
const DEFAULT_ZOOM = 7;

// Cores oficiais do esquema Universal Blue (tabela CSV do RainViewer),
// por refletividade em dBZ — usadas só para desenhar a legenda.
const LEGEND_GRADIENT =
  "linear-gradient(to right, #cec087 0%, #6cd1eb 12%, #00a3e0 22%, #0070a3 34%, #004e78 44%, #ffe000 52%, #ffaa00 60%, #ff8100 68%, #f23600 74%, #c10000 82%, #5d0000 88%, #ff9fff 94%, #ffffff 100%)";
const LEGEND_LABELS: { label: string; at: number }[] = [
  { label: "Fraca", at: 8 },
  { label: "Moderada", at: 34 },
  { label: "Forte", at: 58 },
  { label: "Muito forte", at: 80 },
  { label: "Extrema", at: 100 },
];

async function fetchRainViewerFrames(): Promise<{ host: string; frames: RainViewerFrame[]; pastCount: number } | null> {
  try {
    const res = await fetch("https://api.rainviewer.com/public/weather-maps.json");
    if (!res.ok) return null;
    const data: any = await res.json();
    const past: RainViewerFrame[] = data?.radar?.past ?? [];
    const nowcast: RainViewerFrame[] = data?.radar?.nowcast ?? [];
    const frames = [...past, ...nowcast];
    if (!frames.length || !data.host) return null;
    return { host: data.host, frames, pastCount: past.length };
  } catch {
    return null;
  }
}

function fmtTime(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function fmtAgo(unixSeconds: number): string {
  const min = Math.round((Date.now() / 1000 - unixSeconds) / 60);
  if (min <= 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `há ${h}h${String(m).padStart(2, "0")}` : `há ${h}h`;
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

export function RainRadarMapCard({ lat, lon }: { lat: number; lon: number }) {
  const mapElRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layersRef = useRef<L.TileLayer[]>([]);
  const markerRef = useRef<L.Marker | null>(null);
  const shownRef = useRef<number>(-1);

  const [host, setHost] = useState("");
  const [frames, setFrames] = useState<RainViewerFrame[] | null>(null);
  const [pastCount, setPastCount] = useState(0);
  const [frameIndex, setFrameIndex] = useState(0);
  const [loadedCount, setLoadedCount] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  // Horários reais disponíveis (uma vez).
  useEffect(() => {
    let cancelled = false;
    fetchRainViewerFrames().then((data) => {
      if (cancelled) return;
      if (!data) {
        setError(true);
        setLoading(false);
        return;
      }
      setHost(data.host);
      setFrames(data.frames);
      setPastCount(data.pastCount);
      // Abre no quadro observado mais recente (não numa previsão).
      setFrameIndex(Math.max(0, data.pastCount - 1));
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Cria o mapa uma única vez, com o contêiner já visível.
  useEffect(() => {
    const el = mapElRef.current;
    if (!el || mapRef.current) return;

    const reduced = prefersReducedMotion();
    const map = L.map(el, {
      center: [lat, lon],
      zoom: DEFAULT_ZOOM,
      minZoom: 3,
      // Até 9: no 8 a chuva está na resolução máxima (bloco de 512 do
      // zoom 7); no 9 ainda dá para ver, ampliada 2x. Mais que isso só
      // borraria.
      maxZoom: 9,
      zoomControl: true,
      attributionControl: true,
      scrollWheelZoom: false,
      // No celular, arrastar com um dedo rola a página; zoom de pinça e
      // os botões +/− continuam funcionando.
      dragging: !L.Browser.mobile,
      zoomAnimation: !reduced,
      fadeAnimation: !reduced,
    });
    map.attributionControl.setPrefix(false);

    // Mapa-base: OpenStreetMap padrão, escurecido por CSS
    // (.radar-base-tiles no index.css). O CARTO "dark_all" passou a
    // exigir chave e desenhava "API KEY REQUIRED" por cima do mapa.
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      className: "radar-base-tiles",
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · radar © RainViewer',
    }).addTo(map);

    // Marcador da localização, com um pulso suave (CSS .radar-me).
    markerRef.current = L.marker([lat, lon], {
      icon: L.divIcon({ className: "radar-me-icon", html: '<span class="radar-me"></span>', iconSize: [18, 18] }),
      keyboard: false,
      interactive: false,
      zIndexOffset: 1000,
    }).addTo(map);
    mapRef.current = map;

    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);

    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      layersRef.current = [];
      markerRef.current = null;
      shownRef.current = -1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recentraliza quando o usuário troca de cidade.
  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.setView([lat, lon], mapRef.current.getZoom());
    markerRef.current?.setLatLng([lat, lon]);
  }, [lat, lon]);

  // Cria uma camada por horário. A do horário mostrado entra primeiro; as
  // outras só depois que ela terminar de carregar (assim a primeira
  // imagem aparece rápido e o resto carrega em segundo plano).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !frames || !host) return;

    const loaded = new Set<number>();
    const start = Math.max(0, pastCount - 1);
    const layers = frames.map((frame, i) => {
      const layer = L.tileLayer(`${host}${frame.path}/512/{z}/{x}/{y}/2/1_1.png`, {
        tileSize: 512,
        zoomOffset: -1,
        // Em zoom do mapa: 8 = bloco de 512 do zoom 7 do RainViewer, o
        // máximo que ele fornece.
        maxNativeZoom: 8,
        maxZoom: 9,
        opacity: i === start ? RADAR_OPACITY : 0,
        className: "radar-frame",
        zIndex: 10,
        // Durante a animação não baixa blocos de zoom intermediário.
        updateWhenZooming: false,
      });
      layer.on("load", () => {
        if (!loaded.has(i)) {
          loaded.add(i);
          setLoadedCount(loaded.size);
        }
      });
      return layer;
    });
    layersRef.current = layers;
    shownRef.current = start;
    setLoadedCount(0);

    layers[start].addTo(map);
    const addRest = () => layers.forEach((l, i) => i !== start && l.addTo(map));
    layers[start].once("load", addRest);
    // Se o primeiro "load" não vier (erro de rede em algum bloco), não
    // deixa o resto preso para sempre.
    const fallback = setTimeout(addRest, 4000);

    return () => {
      clearTimeout(fallback);
      layers.forEach((l) => l.off().remove());
      layersRef.current = [];
      shownRef.current = -1;
    };
  }, [frames, host, pastCount]);

  // Troca de horário = troca de opacidade (transição CSS em .radar-frame).
  useEffect(() => {
    const layers = layersRef.current;
    if (!layers.length) return;
    const prev = shownRef.current;
    if (prev === frameIndex) return;
    layers[frameIndex]?.setOpacity(RADAR_OPACITY);
    if (prev >= 0) layers[prev]?.setOpacity(0);
    shownRef.current = frameIndex;
  }, [frameIndex]);

  const total = frames?.length ?? 0;
  const allLoaded = total > 0 && loadedCount >= total;

  // Reprodução: segura o último quadro um pouco mais antes de recomeçar.
  useEffect(() => {
    if (!playing || total < 2) return;
    const delay = frameIndex === total - 1 ? LAST_FRAME_HOLD_MS : FRAME_MS;
    const id = setTimeout(() => setFrameIndex((i) => (i + 1) % total), delay);
    return () => clearTimeout(id);
  }, [playing, frameIndex, total]);

  function recenter() {
    mapRef.current?.setView([lat, lon], DEFAULT_ZOOM, { animate: !prefersReducedMotion() });
  }

  const frame = frames?.[frameIndex];
  const isForecast = frame != null && frameIndex >= pastCount;

  return (
    <div className="px-5 mt-5">
      <div className="glass rounded-3xl p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-1.5 min-w-0">
            <CloudRain className="w-4 h-4 text-white/60 shrink-0" />
            <p className="text-[11px] font-semibold text-white/60 uppercase tracking-wide truncate">Radar de chuva</p>
            <InfoButton title="Radar de chuva">
              <p>
                Imagem real de radar meteorológico mostrando onde choveu nas últimas 2 horas, de
                10 em 10 minutos. Toque em ▶ para ver o movimento da chuva.
              </p>
              <p>
                As cores seguem a intensidade medida pelo radar (refletividade): azul claro é
                chuva fraca, azul escuro moderada, amarelo e laranja forte, vermelho muito forte,
                e rosa/branco indica chuva extrema, muitas vezes com granizo.
              </p>
              <p>
                Fonte: RainViewer, mosaico público de radares — não é a rede de estações do INMET.
                Onde não há radar por perto, a chuva pode não aparecer.
              </p>
            </InfoButton>
          </div>
          {frame && (
            <div className="flex items-baseline gap-1.5 shrink-0">
              <span className={`text-[13px] font-semibold tabular-nums ${isForecast ? "text-amber-300" : ""}`}>
                {fmtTime(frame.time)}
              </span>
              <span className="text-[10.5px] text-white/45">
                {isForecast ? "previsão" : frameIndex === pastCount - 1 ? "mais recente" : fmtAgo(frame.time)}
              </span>
            </div>
          )}
        </div>

        <div className="relative w-full h-64 sm:h-80 md:h-96 rounded-2xl overflow-hidden bg-[#1f2023]">
          <div ref={mapElRef} className="absolute inset-0 z-0" />
          {!loading && !error && (
            <button
              onClick={recenter}
              className="absolute top-2.5 right-2.5 z-[500] w-[30px] h-[30px] rounded-[10px] bg-[rgba(28,26,23,0.88)] border border-white/10 flex items-center justify-center text-[var(--text-primary)] hover:bg-[#2a2724]"
              aria-label="Centralizar na sua cidade"
              title="Centralizar"
            >
              <LocateFixed className="w-4 h-4" />
            </button>
          )}
          {!loading && !error && total > 1 && !allLoaded && (
            <div className="absolute bottom-2 left-2 z-[500] flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[10px] text-white/75">
              <Loader2 className="w-3 h-3 animate-spin" />
              Carregando quadros {Math.min(loadedCount, total)}/{total}
            </div>
          )}
          {loading && (
            <div className="absolute inset-0 z-[500] flex items-center justify-center gap-2 text-xs text-white/60 bg-black/30">
              <Loader2 className="w-4 h-4 animate-spin" /> Carregando radar…
            </div>
          )}
          {error && !loading && (
            <div className="absolute inset-0 z-[500] flex items-center justify-center px-6 text-center text-xs text-white/70 bg-black/50">
              Radar indisponível no momento — não foi possível carregar os dados reais.
            </div>
          )}
        </div>

        {!loading && !error && frames && total > 1 && (
          <div className="flex items-center gap-3 mt-3">
            <button
              onClick={() => setPlaying((p) => !p)}
              disabled={loadedCount < 2}
              className="w-10 h-10 rounded-full bg-[var(--clay)] text-white flex items-center justify-center shrink-0 disabled:opacity-40 shadow-[0_4px_14px_-4px_rgba(193,122,90,0.7)]"
              aria-label={playing ? "Pausar animação do radar" : "Reproduzir animação do radar"}
            >
              {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>
            <div className="flex-1 min-w-0">
              {/* Marcas de cada quadro (a de previsão em âmbar) */}
              <div className="flex gap-[3px] mb-1.5" aria-hidden="true">
                {frames.map((f, i) => (
                  <button
                    key={f.time}
                    tabIndex={-1}
                    onClick={() => {
                      setPlaying(false);
                      setFrameIndex(i);
                    }}
                    className={`h-1.5 flex-1 rounded-full transition-colors ${
                      i === frameIndex
                        ? i >= pastCount
                          ? "bg-amber-300"
                          : "bg-[var(--clay)]"
                        : i >= pastCount
                          ? "bg-amber-300/25"
                          : "bg-white/15 hover:bg-white/30"
                    }`}
                  />
                ))}
              </div>
              <input
                type="range"
                min={0}
                max={total - 1}
                value={frameIndex}
                onChange={(e) => {
                  setPlaying(false);
                  setFrameIndex(Number(e.target.value));
                }}
                className="radar-slider w-full"
                aria-label="Horário do radar"
                aria-valuetext={frame ? fmtTime(frame.time) : undefined}
              />
              <div className="flex justify-between text-[10px] text-white/45 tabular-nums">
                <span>{fmtTime(frames[0].time)}</span>
                <span>{fmtTime(frames[total - 1].time)}</span>
              </div>
            </div>
          </div>
        )}

        {!loading && !error && (
          <div className="mt-3">
            <div className="h-2 rounded-full" style={{ background: LEGEND_GRADIENT }} aria-hidden="true" />
            <div className="relative h-3.5 mt-1 text-[9.5px] text-white/50">
              {LEGEND_LABELS.map((l) => (
                <span
                  key={l.label}
                  className="absolute top-0 whitespace-nowrap"
                  style={{
                    left: `${l.at}%`,
                    transform: l.at >= 100 ? "translateX(-100%)" : l.at <= 8 ? "translateX(-30%)" : "translateX(-50%)",
                  }}
                >
                  {l.label}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
