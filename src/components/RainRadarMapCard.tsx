import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { CloudRain, Loader2, Pause, Play } from "lucide-react";
import { InfoButton } from "./InfoButton";

// Mapa de chuva real.
//
// Fonte: RainViewer (api.rainviewer.com) — mosaico público, gratuito e
// sem chave, que combina radares meteorológicos reais de várias redes
// (incluindo cobertura no Brasil). Não é a rede de ESTAÇÕES do INMET nem
// o visualizador oficial do INMET — é radar de precipitação real de uma
// fonte agregadora, e o card diz isso (no "i"), nunca "dado do INMET".
//
// Se a API não responder, o card mostra "indisponível" — nunca desenha
// um radar falso.
//
// Correção de layout: o Leaflet mede o tamanho do contêiner no momento
// em que o mapa é criado. Antes o contêiner nascia com display:none
// (enquanto carregava), o Leaflet media 0×0 e só desenhava um pedaço do
// mapa no canto. Agora o contêiner está sempre visível (o "carregando"
// fica por cima) e um ResizeObserver avisa o Leaflet a cada mudança de
// tamanho (rotação do celular, janela redimensionada no desktop).

interface RainViewerFrame {
  time: number;
  path: string;
}

async function fetchRainViewerFrames(): Promise<{ host: string; frames: RainViewerFrame[] } | null> {
  try {
    const res = await fetch("https://api.rainviewer.com/public/weather-maps.json");
    if (!res.ok) return null;
    const data: any = await res.json();
    const past: RainViewerFrame[] = data?.radar?.past ?? [];
    const nowcast: RainViewerFrame[] = data?.radar?.nowcast ?? [];
    const frames = [...past, ...nowcast];
    if (!frames.length || !data.host) return null;
    return { host: data.host, frames };
  } catch {
    return null;
  }
}

function fmtTime(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export function RainRadarMapCard({ lat, lon }: { lat: number; lon: number }) {
  const mapElRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const radarLayerRef = useRef<L.TileLayer | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);

  const [host, setHost] = useState("");
  const [frames, setFrames] = useState<RainViewerFrame[] | null>(null);
  const [frameIndex, setFrameIndex] = useState(0);
  const [pastCount, setPastCount] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  // Horários reais de radar disponíveis (uma vez).
  useEffect(() => {
    let cancelled = false;
    fetchRainViewerFrames().then((data) => {
      if (cancelled) return;
      if (!data) {
        setError(true);
        setLoading(false);
        return;
      }
      const now = Date.now() / 1000;
      const past = data.frames.filter((f) => f.time <= now).length;
      setHost(data.host);
      setFrames(data.frames);
      setPastCount(past);
      // Abre no quadro observado mais recente (não numa previsão).
      setFrameIndex(Math.max(0, past - 1));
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

    const isTouch = L.Browser.mobile;
    const map = L.map(el, {
      center: [lat, lon],
      zoom: 7,
      minZoom: 4,
      maxZoom: 10,
      zoomControl: true,
      attributionControl: true,
      scrollWheelZoom: false,
      // No celular, arrastar com um dedo rola a página em vez de prender
      // o dedo no mapa; o zoom de pinça e os botões +/− continuam.
      dragging: !isTouch,
    });
    map.attributionControl.setPrefix(false);
    // Mapa-base: OpenStreetMap padrão, escurecido por CSS (classe
    // radar-base-tiles no index.css) para combinar com o app. Antes era o
    // CARTO "dark_all", que passou a exigir chave de API e começou a
    // desenhar "API KEY REQUIRED" por cima do mapa.
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      className: "radar-base-tiles",
      attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · radar © RainViewer',
    }).addTo(map);
    markerRef.current = L.circleMarker([lat, lon], {
      radius: 6,
      color: "#ffffff",
      weight: 2,
      fillColor: "#c17a5a",
      fillOpacity: 1,
    }).addTo(map);
    mapRef.current = map;

    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);

    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      radarLayerRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recentraliza quando o usuário troca de cidade.
  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.setView([lat, lon], mapRef.current.getZoom());
    markerRef.current?.setLatLng([lat, lon]);
  }, [lat, lon]);

  // Troca a camada de radar quando o horário selecionado muda.
  useEffect(() => {
    const map = mapRef.current;
    const frame = frames?.[frameIndex];
    if (!map || !frame || !host) return;

    const layer = L.tileLayer(`${host}${frame.path}/256/{z}/{x}/{y}/4/1_1.png`, {
      opacity: 0.7,
      maxZoom: 19,
      // Acima do zoom 7 o RainViewer não tem blocos próprios: amplia o
      // do zoom 7 em vez de pedir um bloco que não existe.
      maxNativeZoom: 7,
      zIndex: 10,
    });
    layer.addTo(map);

    const previous = radarLayerRef.current;
    radarLayerRef.current = layer;
    if (previous) {
      // Tira a camada anterior só depois da nova carregar (sem piscar).
      layer.once("load", () => map.removeLayer(previous));
    }
  }, [frames, frameIndex, host]);

  // Reprodução automática dos últimos quadros.
  useEffect(() => {
    if (!playing || !frames || frames.length < 2) return;
    const id = setInterval(() => setFrameIndex((i) => (i + 1) % frames.length), 700);
    return () => clearInterval(id);
  }, [playing, frames]);

  const frame = frames?.[frameIndex];
  const isForecast = frame != null && frameIndex >= pastCount;

  return (
    <div className="px-5 mt-5">
      <div className="glass rounded-3xl p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-1.5 min-w-0">
            <CloudRain className="w-4 h-4 text-white/60 shrink-0" />
            <p className="text-[11px] font-semibold text-white/60 uppercase tracking-wide truncate">
              Radar de chuva
            </p>
            <InfoButton title="Radar de chuva">
              <p>
                Imagem real de radar meteorológico mostrando onde está chovendo agora e nas
                últimas ~2 horas. Azul = chuva fraca, amarelo/vermelho = chuva forte.
              </p>
              <p>
                Fonte: RainViewer, mosaico público de radares — não é a rede de estações do
                INMET. Os últimos quadros marcados como "previsão" são uma projeção de curtíssimo
                prazo do próprio RainViewer.
              </p>
            </InfoButton>
          </div>
          {frame && (
            <span
              className={`text-[10.5px] font-medium px-2 py-0.5 rounded-full shrink-0 ${
                isForecast ? "bg-amber-400/15 text-amber-300" : "bg-white/8 text-white/60"
              }`}
            >
              {isForecast ? `Previsão ${fmtTime(frame.time)}` : fmtTime(frame.time)}
            </span>
          )}
        </div>

        <div className="relative w-full h-64 sm:h-80 md:h-96 rounded-2xl overflow-hidden bg-[#26282c]">
          <div ref={mapElRef} className="absolute inset-0 z-0" />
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

        {!loading && !error && frames && frames.length > 1 && (
          <div className="flex items-center gap-3 mt-3">
            <button
              onClick={() => setPlaying((p) => !p)}
              className="w-9 h-9 rounded-full bg-white/8 hover:bg-white/15 flex items-center justify-center shrink-0"
              aria-label={playing ? "Pausar animação do radar" : "Reproduzir animação do radar"}
            >
              {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>
            <div className="flex-1 min-w-0">
              <input
                type="range"
                min={0}
                max={frames.length - 1}
                value={frameIndex}
                onChange={(e) => {
                  setPlaying(false);
                  setFrameIndex(Number(e.target.value));
                }}
                className="w-full accent-[var(--clay)]"
                aria-label="Horário do radar"
              />
              <div className="flex justify-between text-[10px] text-white/45 -mt-0.5">
                <span>{fmtTime(frames[0].time)}</span>
                <span>{fmtTime(frames[frames.length - 1].time)}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
