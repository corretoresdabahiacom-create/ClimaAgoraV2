import { useEffect, useRef, useState } from "react";
import { Satellite, Loader2, ImageIcon, Film, Trash2, Download, Play, Pause, Maximize2, X } from "lucide-react";
import { InfoButton } from "./InfoButton";
import { apiFetch } from "../lib/api";

// Imagens de satélite oficiais do INMET — as mesmas funções do site
// inmet-api-front.vercel.app (satélite, área, parâmetro, horário, gerar
// imagem, gerar GIF, limpar), buscando pela nossa função
// /api/inmet-satelite (que fala com apisat.inmet.gov.br).
//
// Diferenças em relação ao site original, por correção:
// - Trocar a ÁREA ou o PARÂMETRO recarrega parâmetros/horários. No site,
//   o evento da área estava ligado errado (a função era executada uma
//   vez no carregamento, não na troca) e o parâmetro nem tinha evento —
//   a lista de horários podia ser de outra combinação.
// - A data do site misturava ano/dia em UTC com o mês no fuso local
//   (getUTCFullYear + getMonth + getUTCDate): na virada do mês, perto da
//   meia-noite UTC, pedia uma data que não existe. Aqui a data vem do
//   próprio servidor, junto com cada horário.
// - Os horários do INMET são UTC (a imagem diz "UTC"), mas o site os
//   mostrava sem aviso. Aqui aparecem no horário de Brasília.
// - O GIF do site baixava TODAS as imagens do dia de uma vez (até ~140
//   imagens de ~350 KB, ~50 MB) e esbarrava no limite de consultas do
//   INMET. Aqui a animação usa só os últimos N quadros, baixados aos
//   poucos, e o GIF é gerado a partir deles.
// - Horário sem imagem é avisado ("o INMET não publicou"), nunca
//   preenchido com outra imagem.

interface Item {
  sigla: string;
  nome: string;
}
interface Hora {
  data: string;
  hora: string;
  utc: string;
}
interface Frame {
  url: string;
  blob: Blob;
  utc: string;
}

const PARAM_HELP: Record<string, string> = {
  IV: "Infravermelho termal: mostra a temperatura do topo das nuvens em tons de cinza — quanto mais branca, mais alta e fria a nuvem. Funciona de dia e de noite.",
  TN: "Topo das nuvens (T °C): a mesma imagem infravermelha colorida pela temperatura. Verde, amarelo e vermelho marcam nuvens muito altas e frias, típicas de chuva forte e tempestade.",
  VA: "Vapor d'água: umidade na média e alta atmosfera, mesmo sem nuvem. Áreas escuras = ar seco.",
  VI: "Visível: como o olho veria do espaço. Só tem imagem durante o dia.",
  CH: "Chuva: estimativa de chuva feita a partir do satélite (GOES + SIMSAT).",
};

async function api<T>(params: Record<string, string>): Promise<T> {
  const qs = new URLSearchParams(params).toString();
  const res = await apiFetch(`/api/inmet-satelite?${qs}`);
  if (!res.ok) {
    let msg = "Não foi possível falar com o INMET agora.";
    try {
      msg = (await res.json()).error || msg;
    } catch {
      /* resposta sem JSON */
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

async function fetchFrame(sel: { sat: string; area: string; param: string }, h: Hora): Promise<Frame> {
  const qs = new URLSearchParams({ op: "imagem", ...sel, data: h.data, hora: h.hora }).toString();
  const res = await apiFetch(`/api/inmet-satelite?${qs}`);
  if (!res.ok) {
    let msg = "Imagem indisponível.";
    try {
      msg = (await res.json()).error || msg;
    } catch {
      /* sem JSON */
    }
    const err = new Error(msg) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  const blob = await res.blob();
  return { url: URL.createObjectURL(blob), blob, utc: h.utc };
}

const TZ = "America/Sao_Paulo";

function fmtHora(utc: string): string {
  const d = new Date(utc);
  const dia = d.toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit" });
  const hoje = new Date().toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit" });
  const hm = d.toLocaleTimeString("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
  return dia === hoje ? `hoje ${hm}` : `${dia} ${hm}`;
}

async function buildGif(frames: Frame[], onProgress: (n: number) => void): Promise<Blob> {
  const { GIFEncoder, quantize, applyPalette } = await import("gifenc");
  const first = await createImageBitmap(frames[0].blob);
  const scale = Math.min(1, 720 / first.width);
  const w = Math.round(first.width * scale);
  const h = Math.round(first.height * scale);
  first.close();

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const gif = GIFEncoder();

  for (let i = 0; i < frames.length; i++) {
    const bmp = await createImageBitmap(frames[i].blob);
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const { data } = ctx.getImageData(0, 0, w, h);
    const palette = quantize(data, 256);
    const index = applyPalette(data, palette);
    gif.writeFrame(index, w, h, { palette, delay: i === frames.length - 1 ? 1500 : 500 });
    onProgress(i + 1);
    // Devolve o controle ao navegador entre quadros (não trava a tela).
    await new Promise((r) => setTimeout(r, 0));
  }
  gif.finish();
  return new Blob([gif.bytes()], { type: "image/gif" });
}

const selectCls =
  "w-full min-w-0 bg-black/25 rounded-lg px-2.5 py-2 text-[13px] outline-none disabled:opacity-50 border border-white/5";

export function InmetSatelliteCard() {
  const [satelites, setSatelites] = useState<Item[]>([]);
  const [areas, setAreas] = useState<Item[]>([]);
  const [parametros, setParametros] = useState<Item[]>([]);
  const [horas, setHoras] = useState<Hora[]>([]);
  const [sat, setSat] = useState("");
  const [area, setArea] = useState("");
  const [param, setParam] = useState("");
  const [horaUtc, setHoraUtc] = useState("");
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [frames, setFrames] = useState<Frame[]>([]);
  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [shownLabel, setShownLabel] = useState("");
  const [busy, setBusy] = useState<null | { text: string; done?: number; total?: number }>(null);
  const [error, setError] = useState<string | null>(null);
  const [frameCount, setFrameCount] = useState(12);
  const [gifUrl, setGifUrl] = useState<string | null>(null);
  const [zoom, setZoom] = useState(false);
  const framesRef = useRef<Frame[]>([]);
  framesRef.current = frames;

  // Libera a memória das imagens ao sair da tela.
  useEffect(
    () => () => {
      framesRef.current.forEach((f) => URL.revokeObjectURL(f.url));
    },
    [],
  );

  // Cascata de listas: satélite -> áreas -> parâmetros -> horários.
  useEffect(() => {
    let off = false;
    setListLoading(true);
    api<Item[]>({ op: "satelites" })
      .then((s) => {
        if (off) return;
        setSatelites(s);
        setSat(s[0]?.sigla ?? "");
      })
      .catch((e) => !off && setListError(e.message))
      .finally(() => !off && setListLoading(false));
    return () => {
      off = true;
    };
  }, []);

  useEffect(() => {
    if (!sat) return;
    let off = false;
    setAreas([]);
    setArea("");
    api<Item[]>({ op: "areas", sat })
      .then((a) => {
        if (off) return;
        setAreas(a);
        setArea((a.find((x) => x.sigla === "BR") ?? a[0])?.sigla ?? "");
      })
      .catch((e) => !off && setListError(e.message));
    return () => {
      off = true;
    };
  }, [sat]);

  useEffect(() => {
    if (!sat || !area) return;
    let off = false;
    setParametros([]);
    setParam("");
    api<Item[]>({ op: "parametros", sat, area })
      .then((p) => {
        if (off) return;
        setParametros(p);
        setParam(p[0]?.sigla ?? "");
      })
      .catch((e) => !off && setListError(e.message));
    return () => {
      off = true;
    };
  }, [sat, area]);

  useEffect(() => {
    if (!sat || !area || !param) return;
    let off = false;
    setHoras([]);
    setHoraUtc("");
    setListError(null);
    api<Hora[]>({ op: "horas", sat, area, param })
      .then((h) => {
        if (off) return;
        setHoras(h);
        setHoraUtc(h[0]?.utc ?? "");
      })
      .catch((e) => !off && setListError(e.message));
    return () => {
      off = true;
    };
  }, [sat, area, param]);

  // Animação.
  useEffect(() => {
    if (!playing || frames.length < 2) return;
    const id = setInterval(() => setFrameIdx((i) => (i + 1) % frames.length), 600);
    return () => clearInterval(id);
  }, [playing, frames.length]);

  const nomeDe = (list: Item[], sigla: string) => list.find((x) => x.sigla === sigla)?.nome ?? sigla;
  const selecao = { sat, area, param };
  const pronto = !!(sat && area && param && horas.length);

  function limpar() {
    frames.forEach((f) => URL.revokeObjectURL(f.url));
    if (gifUrl) URL.revokeObjectURL(gifUrl);
    setFrames([]);
    setFrameIdx(0);
    setPlaying(false);
    setGifUrl(null);
    setError(null);
    setShownLabel("");
    setZoom(false);
  }

  async function gerarImagem() {
    const h = horas.find((x) => x.utc === horaUtc);
    if (!h) return;
    setBusy({ text: "Carregando imagem do INMET…" });
    setError(null);
    try {
      const f = await fetchFrame(selecao, h);
      limpar();
      setFrames([f]);
      setShownLabel(`${nomeDe(satelites, sat)} · ${nomeDe(areas, area)} · ${nomeDe(parametros, param)}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function gerarAnimacao() {
    // Últimos N horários, do mais antigo para o mais recente.
    const alvo = horas.slice(0, frameCount).reverse();
    if (alvo.length < 2) {
      setError("Poucos horários disponíveis para animar.");
      return;
    }
    setError(null);
    setBusy({ text: "Baixando quadros", done: 0, total: alvo.length });
    const got: (Frame | null)[] = new Array(alvo.length).fill(null);
    let done = 0;
    let limitMsg: string | null = null;
    // No máximo 3 downloads ao mesmo tempo, para não estourar o limite
    // de consultas do INMET.
    let next = 0;
    async function worker() {
      while (next < alvo.length && !limitMsg) {
        const i = next++;
        try {
          got[i] = await fetchFrame(selecao, alvo[i]);
        } catch (e) {
          if ((e as { status?: number }).status === 429) limitMsg = (e as Error).message;
        }
        done++;
        setBusy({ text: "Baixando quadros", done, total: alvo.length });
      }
    }
    await Promise.all([worker(), worker(), worker()]);
    const ok = got.filter((f): f is Frame => f !== null);
    setBusy(null);
    if (ok.length < 2) {
      ok.forEach((f) => URL.revokeObjectURL(f.url));
      setError(limitMsg ?? "Não foi possível baixar imagens suficientes para a animação.");
      return;
    }
    limpar();
    setFrames(ok);
    setFrameIdx(0);
    setPlaying(true);
    setShownLabel(`${nomeDe(satelites, sat)} · ${nomeDe(areas, area)} · ${nomeDe(parametros, param)}`);
    if (limitMsg || ok.length < alvo.length) {
      setError(
        `${alvo.length - ok.length} de ${alvo.length} quadros não vieram${limitMsg ? " (limite de consultas do INMET)" : " (horários sem imagem)"} — a animação usa os ${ok.length} disponíveis.`,
      );
    }
  }

  async function baixarGif() {
    if (frames.length < 2) return;
    setBusy({ text: "Gerando GIF", done: 0, total: frames.length });
    try {
      const blob = await buildGif(frames, (n) => setBusy({ text: "Gerando GIF", done: n, total: frames.length }));
      if (gifUrl) URL.revokeObjectURL(gifUrl);
      const url = URL.createObjectURL(blob);
      setGifUrl(url);
      const a = document.createElement("a");
      a.href = url;
      a.download = `inmet-${sat}-${area}-${param}-${frames[frames.length - 1].utc.slice(0, 16).replace(/[-:T]/g, "")}.gif`;
      a.click();
    } catch {
      setError("Não foi possível gerar o GIF neste aparelho.");
    } finally {
      setBusy(null);
    }
  }

  const frame = frames[frameIdx];
  const isAnim = frames.length > 1;

  return (
    <div className="px-5 mt-5">
      <div className="glass rounded-3xl p-4">
        <div className="flex items-center gap-1.5 mb-3">
          <Satellite className="w-4 h-4 text-white/60 shrink-0" />
          <p className="text-[11px] font-semibold text-white/60 uppercase tracking-wide">Satélite INMET</p>
          <InfoButton title="Satélite INMET">
            <p>
              Imagens oficiais de satélite do INMET (apisat.inmet.gov.br): GOES, GOES + SIMSAT
              (estimativa de chuva) e Satélite + COSMO (campos do modelo meteorológico).
            </p>
            {param && PARAM_HELP[param] && <p>{PARAM_HELP[param]}</p>}
            <p>
              O INMET publica em horário UTC, com atraso de cerca de 40 minutos; aqui os horários
              aparecem no horário de Brasília. Ficam disponíveis as últimas 24 horas.
            </p>
          </InfoButton>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <label className="flex flex-col gap-1 min-w-0">
            <span className="text-[10px] text-white/45">Satélite</span>
            <select className={selectCls} value={sat} onChange={(e) => setSat(e.target.value)} disabled={!satelites.length}>
              {satelites.map((s) => (
                <option key={s.sigla} value={s.sigla}>
                  {s.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 min-w-0">
            <span className="text-[10px] text-white/45">Área</span>
            <select className={selectCls} value={area} onChange={(e) => setArea(e.target.value)} disabled={!areas.length}>
              {areas.map((a) => (
                <option key={a.sigla} value={a.sigla}>
                  {a.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 min-w-0">
            <span className="text-[10px] text-white/45">Parâmetro</span>
            <select
              className={selectCls}
              value={param}
              onChange={(e) => setParam(e.target.value)}
              disabled={!parametros.length}
            >
              {parametros.map((p) => (
                <option key={p.sigla} value={p.sigla}>
                  {p.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 min-w-0">
            <span className="text-[10px] text-white/45">Horário (Brasília)</span>
            <select
              className={selectCls}
              value={horaUtc}
              onChange={(e) => setHoraUtc(e.target.value)}
              disabled={!horas.length}
            >
              {horas.map((h) => (
                <option key={h.utc} value={h.utc}>
                  {fmtHora(h.utc)}
                </option>
              ))}
            </select>
          </label>
        </div>

        {listLoading && !satelites.length && (
          <p className="flex items-center gap-2 text-xs text-white/50 mt-3">
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Buscando opções no INMET…
          </p>
        )}
        {listError && <p className="text-xs text-red-300 mt-3">{listError}</p>}
        {!listError && sat && area && param && !horas.length && !listLoading && (
          <p className="text-[11px] text-white/45 mt-2">Carregando horários…</p>
        )}

        <div className="flex flex-wrap items-center gap-2 mt-3">
          <button
            onClick={gerarImagem}
            disabled={!pronto || !!busy}
            className="flex items-center gap-1.5 bg-[var(--clay)] text-white text-xs font-semibold rounded-xl px-3.5 py-2.5 disabled:opacity-50"
          >
            <ImageIcon className="w-4 h-4" /> Gerar imagem
          </button>
          <div className="flex items-center rounded-xl bg-white/8 overflow-hidden">
            <button
              onClick={gerarAnimacao}
              disabled={!pronto || !!busy}
              className="flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2.5 hover:bg-white/10 disabled:opacity-50"
            >
              <Film className="w-4 h-4" /> Animar
            </button>
            <select
              value={frameCount}
              onChange={(e) => setFrameCount(Number(e.target.value))}
              className="bg-transparent text-[11px] text-white/70 pr-2 py-2.5 outline-none border-l border-white/10 pl-2"
              aria-label="Quantidade de quadros da animação"
            >
              {[6, 12, 24].map((n) => (
                <option key={n} value={n}>
                  {n} quadros
                </option>
              ))}
            </select>
          </div>
          {frames.length > 0 && (
            <button
              onClick={limpar}
              disabled={!!busy}
              className="flex items-center gap-1.5 text-xs font-semibold text-red-300 rounded-xl px-3 py-2.5 hover:bg-red-400/10 disabled:opacity-50"
            >
              <Trash2 className="w-4 h-4" /> Limpar imagem
            </button>
          )}
        </div>

        {busy && (
          <div className="mt-3">
            <p className="flex items-center gap-2 text-xs text-white/60">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {busy.text}
              {busy.total != null && ` ${busy.done ?? 0}/${busy.total}`}
            </p>
            {busy.total != null && (
              <div className="h-1 rounded-full bg-black/30 mt-1.5 overflow-hidden">
                <div
                  className="h-full bg-[var(--clay)] transition-all"
                  style={{ width: `${((busy.done ?? 0) / busy.total) * 100}%` }}
                />
              </div>
            )}
          </div>
        )}
        {error && <p className="text-xs text-amber-300/90 mt-3">{error}</p>}

        {frame && (
          <div className="mt-3">
            <div className="flex items-center justify-between gap-2 text-[11px] text-white/55 mb-1.5">
              <span className="truncate">{shownLabel}</span>
              <span className="shrink-0 font-semibold text-white/80">{fmtHora(frame.utc)}</span>
            </div>
            <button
              onClick={() => setZoom(true)}
              className="relative block w-full rounded-2xl overflow-hidden bg-black group"
              aria-label="Ampliar imagem"
            >
              <img src={frame.url} alt={`Imagem de satélite do INMET — ${shownLabel}, ${fmtHora(frame.utc)}`} className="block mx-auto max-w-full max-h-[70vh] h-auto" />
              <span className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/60 flex items-center justify-center text-white/90 opacity-80 group-hover:opacity-100">
                <Maximize2 className="w-4 h-4" />
              </span>
            </button>

            {isAnim && (
              <div className="flex items-center gap-3 mt-2">
                <button
                  onClick={() => setPlaying((p) => !p)}
                  className="w-9 h-9 rounded-full bg-white/8 hover:bg-white/15 flex items-center justify-center shrink-0"
                  aria-label={playing ? "Pausar animação" : "Reproduzir animação"}
                >
                  {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={frames.length - 1}
                  value={frameIdx}
                  onChange={(e) => {
                    setPlaying(false);
                    setFrameIdx(Number(e.target.value));
                  }}
                  className="flex-1 min-w-0 accent-[var(--clay)]"
                  aria-label="Quadro da animação"
                />
                <button
                  onClick={baixarGif}
                  disabled={!!busy}
                  className="flex items-center gap-1.5 text-xs font-semibold text-sky-300 shrink-0 disabled:opacity-50"
                >
                  <Download className="w-4 h-4" /> Baixar GIF
                </button>
              </div>
            )}
          </div>
        )}

        {!frame && !busy && pronto && (
          <p className="text-[11px] text-white/40 mt-3">
            Escolha as opções e toque em <strong className="text-white/60">Gerar imagem</strong> ou{" "}
            <strong className="text-white/60">Animar</strong>. Cada imagem tem cerca de 300 KB.
          </p>
        )}
      </div>

      {zoom && frame && (
        <div className="fixed inset-0 z-[2000] bg-black/95 flex flex-col" onClick={() => setZoom(false)}>
          <div className="flex items-center justify-between gap-2 px-4 py-3 text-white/80 text-xs">
            <span className="truncate">
              {shownLabel} · {fmtHora(frame.utc)}
            </span>
            <button className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center shrink-0" aria-label="Fechar">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-auto flex items-center justify-center p-2">
            <img src={frame.url} alt="" className="max-w-none w-[160%] sm:w-auto sm:max-w-full sm:max-h-full" />
          </div>
        </div>
      )}
    </div>
  );
}
