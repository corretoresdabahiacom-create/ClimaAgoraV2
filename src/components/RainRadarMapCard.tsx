import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { CloudRain, Loader2, Pause, Play } from "lucide-react";

// Mapa de chuva real, abaixo do card "Tendência de Agora".
//
// Fonte: RainViewer (api.rainviewer.com) — mosaico público, gratuito e
// sem chave, que combina radares meteorológicos reais de várias redes
// (incluindo cobertura no Brasil). Não é a mesma coisa que a rede de
// ESTAÇÕES do INMET (pontos fixos com pluviômetro) nem o visualizador
// oficial do INMET (satélite/radar próprio) — é um radar de precipitação
// real, mas de uma fonte agregadora terceira. Deixamos isso explícito no
// rodapé do card, nunca apresentando como "dado oficial do INMET".
//
// Se a API não responder, o card mostra "indisponível" — nunca desenha
// um radar falso ou usa a última posição do mouse como se fosse chuva.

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

export function RainRadarMapCard({ lat, lon }: { lat: number; lon: number }) {
  const mapElRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const radarLayerRef = useRef<L.TileLayer | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const playTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [host, setHost] = useState("");
  const [frames, setFrames] = useState<RainViewerFrame[] | null>(null);
  const [frameIndex, setFrameIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  // Busca os horários reais de radar disponíveis (uma vez).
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
      setFrameIndex(data.frames.length - 1);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Cria o mapa uma única vez.
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current, {
      center: [lat, lon],
      zoom: 7,
      zoomControl: true,
      attributionControl: true,
      scrollWheelZoom: false,
    });
    L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
      subdomains: "abcd",
      maxZoom: 19,
      attribution: "© OpenStreetMap, © CARTO, radar © RainViewer",
    }).addTo(map);
    markerRef.current = L.marker([lat, lon]).addTo(map);
    mapRef.current = map;

    return () => {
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

  // Troca a camada de radar quando o quadro (horário) selecionado muda.
  useEffect(() => {
    const map = mapRef.current;
    const frame = frames?.[frameIndex];
    if (!map || !frame || !host) return;

    const layer = L.tileLayer(`${host}${frame.path}/256/{z}/{x}/{y}/4/1_1.png`, {
      opacity: 0.65,
      maxZoom: 19,
      zIndex: 10,
    });
    layer.addTo(map);

    const previous = radarLayerRef.current;
    radarLayerRef.current = layer;
    if (previous) {
      // Remove a camada anterior só depois da nova carregar, pra não
      // piscar um mapa sem radar por um instante.
      layer.once("load", () => map.removeLayer(previous));
    }
  }, [frames, frameIndex, host]);

  // Reprodução automática das últimas horas de radar.
  useEffect(() => {
    if (!playing || !frames || frames.length < 2) return;
    playTimerRef.current = setInterval(() => {
      setFrameIndex((i) => (i + 1) % frames.length);
    }, 700);
    return () => {
      if (playTimerRef.current) clearInterval(playTimerRef.current);
    };
  }, [playing, frames]);

  const frame = frames?.[frameIndex];

  return (
    <div className="px-5 mt-5">
      <div className="glass rounded-3xl p-4">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5">
            <CloudRain className="w-4 h-4 text-white/60" />
            <p className="text-[11px] font-semibold text-white/60 uppercase tracking-wide">Radar de Chuva</p>
          </div>
          {frame && (
            <span className="text-[10px] text-white/45">
              {new Date(frame.time * 1000).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
            </span>
          )}
        </div>

        {loading && (
          <div className="h-48 flex items-center justify-center text-white/50 gap-2 text-xs">
            <Loader2 className="w-4 h-4 animate-spin" /> Carregando radar real...
          </div>
        )}

        {error && !loading && (
          <p className="text-xs text-white/50 py-8 text-center">
            Radar indisponível no momento — não foi possível carregar dados reais do RainViewer.
          </p>
        )}

        <div
          ref={mapElRef}
          className="w-full h-48 rounded-2xl overflow-hidden"
          style={{ display: loading || error ? "none" : "block" }}
        />

        {!loading && !error && frames && frames.length > 1 && (
          <div className="flex items-center gap-2 mt-2">
            <button
              onClick={() => setPlaying((p) => !p)}
              className="glass rounded-full p-1.5 shrink-0"
              aria-label={playing ? "Pausar" : "Reproduzir"}
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
            <input
              type="range"
              min={0}
              max={frames.length - 1}
              value={frameIndex}
              onChange={(e) => {
                setPlaying(false);
                setFrameIndex(Number(e.target.value));
              }}
              className="flex-1 accent-sky-400"
            />
          </div>
        )}

        <p className="text-[10px] text-white/40 mt-2">
          Radar meteorológico real (RainViewer, mosaico de radares) — não é a rede de estações do
          INMET. Arraste para explorar o mapa.
        </p>
      </div>
    </div>
  );
}
