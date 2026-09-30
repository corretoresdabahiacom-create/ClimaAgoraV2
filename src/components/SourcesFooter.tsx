import { useState } from "react";
import { Database } from "lucide-react";
import { TermsModal } from "./TermsModal";

// Créditos das fontes de dados, visíveis para TODOS (antes só o admin via
// o nome da fonte em alguns cards). Várias licenças exigem a atribuição
// junto do dado exibido:
// - Open-Meteo: CC BY 4.0 ("dados de Open-Meteo.com").
// - OpenStreetMap / Nominatim: ODbL ("© colaboradores do OpenStreetMap").
// - Copernicus (CAMS e C3S/ERA5, via Open-Meteo): frase de atribuição e
//   isenção da Comissão Europeia/ECMWF.
// - TICON-4 / GESLA-4 (constantes de maré): CC BY 4.0.
// - GeoNames (base da busca de cidades do Open-Meteo): CC BY 4.0.
const LICENSES: Record<string, string> = {
  "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/deed.pt_BR",
  ODbL: "https://opendatacommons.org/licenses/odbl/",
};
const SOURCES: { what: string; name: string; url: string; note?: keyof typeof LICENSES }[] = [
  { what: "Previsão, histórico e qualidade do ar", name: "Open-Meteo.com", url: "https://open-meteo.com/", note: "CC BY 4.0" },
  { what: "Busca de cidades", name: "GeoNames, via Open-Meteo", url: "https://www.geonames.org/", note: "CC BY 4.0" },
  { what: "Alertas oficiais, previsão oficial e imagens de satélite", name: "INMET", url: "https://portal.inmet.gov.br/" },
  { what: "Localização da cidade", name: "© colaboradores do OpenStreetMap", url: "https://www.openstreetmap.org/copyright", note: "ODbL" },
  { what: "Códigos dos municípios", name: "IBGE", url: "https://servicodados.ibge.gov.br/" },
  { what: "Dengue, chikungunya e zika", name: "InfoDengue (Fiocruz/FGV)", url: "https://info.dengue.mat.br/" },
  { what: "Tábua de maré", name: "TICON-4 / GESLA-4 via @neaps", url: "https://github.com/neaps/tide-database", note: "CC BY 4.0" },
  { what: "Notícias", name: "NewsData.io", url: "https://newsdata.io/" },
  { what: "Reserva dos alertas do INMET", name: "radarmeteorologico.com.br", url: "https://radarmeteorologico.com.br/" },
];

export function SourcesFooter() {
  const year = new Date().getFullYear();
  const [showTerms, setShowTerms] = useState(false);
  return (
    <footer className="px-5 mt-6" aria-labelledby="fontes-titulo">
      <div className="glass rounded-3xl p-4">
        <div className="flex items-center gap-2 mb-2">
          <Database className="w-4 h-4 text-white/60" />
          <h2 id="fontes-titulo" className="text-[11px] font-semibold text-white/70 uppercase tracking-wide">
            Fontes dos dados
          </h2>
        </div>
        <ul className="flex flex-col gap-1.5 text-xs text-white/70 leading-snug">
          {SOURCES.map((s) => (
            <li key={s.name}>
              <span className="text-white/55">{s.what}: </span>
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-sky-300 underline underline-offset-2">
                {s.name}
              </a>
              {s.note && (
                <span className="text-white/55">
                  {" ("}
                  <a href={LICENSES[s.note]} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                    {s.note}
                  </a>
                  )
                </span>
              )}
            </li>
          ))}
        </ul>
        <p className="text-[11px] text-white/55 leading-snug mt-3">
          Contém informações modificadas do Copernicus Atmosphere Monitoring Service e do Copernicus
          Climate Change Service ({year}), obtidas via Open-Meteo. Nem a Comissão Europeia nem o ECMWF
          se responsabilizam pelo uso dessas informações.
        </p>
        <div className="border-t border-white/10 mt-3 pt-3 flex flex-col gap-1.5 text-xs text-white/65">
          <button onClick={() => setShowTerms(true)} className="self-start text-sky-300 underline underline-offset-2 py-1">
            Termos e privacidade
          </button>
          <p>
            Encarregado de dados (LGPD):{" "}
            <a href="mailto:admmeuarmazem@gmail.com" className="text-sky-300 underline underline-offset-2">
              admmeuarmazem@gmail.com
            </a>
          </p>
        </div>
      </div>
      {showTerms && <TermsModal onClose={() => setShowTerms(false)} />}
    </footer>
  );
}
