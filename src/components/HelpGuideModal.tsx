import { X, HelpCircle } from "lucide-react";
import { Dialog } from "./Dialog";

interface GuideSection {
  title: string;
  content: React.ReactNode;
}

const SECTIONS: GuideSection[] = [
  {
    title: "Clima Atual e Tendência",
    content: (
      <>
        <p>
          Temperatura, condição e sensação térmica de agora, calculadas pelo modelo
          meteorológico do <strong>Open-Meteo</strong> (atualizado a cada 15 minutos) —
          não é a leitura de um termômetro na sua rua. A linha de tendência mostra a
          temperatura prevista para as próximas horas.
        </p>
      </>
    ),
  },
  {
    title: "Precipitação",
    content: (
      <p>
        Chuva da última hora estimada pelo modelo meteorológico, em milímetros (1mm =
        1 litro de água por m²). Não é pluviômetro: chuvas muito localizadas podem não
        aparecer. Fonte: Open-Meteo. "—" quando a fonte não informou.
      </p>
    ),
  },
  {
    title: "Visibilidade",
    content: (
      <p>
        Distância máxima na qual um objeto ainda pode ser identificado a olho nu,
        calculada a partir de umidade, neblina e partículas na atmosfera agora.
      </p>
    ),
  },
  {
    title: "Umidade",
    content: (
      <p>
        Umidade relativa do ar agora — porcentagem de vapor d'água em relação ao
        máximo que o ar poderia reter nessa temperatura, estimada pelo modelo a 2m
        de altura.
      </p>
    ),
  },
  {
    title: "Pressão",
    content: (
      <p>
        Pressão atmosférica ajustada ao nível do mar, em hectopascal (hPa). A média
        global é 1013 hPa — valores mais baixos costumam indicar aproximação de mau
        tempo.
      </p>
    ),
  },
  {
    title: "Sensação Térmica",
    content: (
      <p>
        Temperatura que o corpo realmente percebe, combinando temperatura do ar,
        umidade e vento — pode ser bem diferente da temperatura "seca" do topo da tela.
      </p>
    ),
  },
  {
    title: "Previsão Horária",
    content: (
      <p>
        Temperatura e chance de chuva reais, hora a hora, para as próximas 24h — dado
        direto do modelo do Open-Meteo, sem interpolação artificial.
      </p>
    ),
  },
  {
    title: "Satélite INMET",
    content: (
      <p>
        Imagens oficiais de satélite do <strong>INMET</strong>: escolha o satélite, a área, o
        parâmetro (nuvens, estimativa de chuva, campos do modelo) e o horário, ou gere uma animação
        das últimas imagens. O INMET publica em UTC, com cerca de 40 minutos de atraso; aqui os
        horários aparecem no horário de Brasília. Horário sem imagem é avisado, nunca trocado por
        outra imagem.
      </p>
    ),
  },
  {
    title: "Alertas do INMET",
    content: (
      <p>
        Avisos meteorológicos oficiais do <strong>INMET</strong> para o seu município, separados em
        "Agora" e "Próximos dias". Quando a consulta falha, o card diz que não foi possível
        verificar — nunca mostra "sem alertas" sem ter conferido.
      </p>
    ),
  },
  {
    title: "Previsão de Vários Dias",
    content: (
      <>
        <p>
          Máxima e mínima real de cada dia, com chuva em mm e % de chance. A etiqueta
          colorida mostra a fonte: <strong>INMET</strong> (órgão oficial brasileiro)
          quando cobre a data, ou <strong>Open-Meteo</strong> quando não cobre.
        </p>
      </>
    ),
  },
  {
    title: "Índice UV",
    content: (
      <p>
        Escala oficial da <strong>Organização Mundial da Saúde</strong>, medida via
        satélite e modelo atmosférico — posição do sol, nuvens e camada de ozônio.
      </p>
    ),
  },
  {
    title: "Qualidade do Ar",
    content: (
      <p>
        Escala oficial <strong>US AQI (EPA)</strong>, a partir da concentração real de
        poluentes (PM2.5, PM10, NO₂, O₃, SO₂, CO) do modelo do Open-Meteo.
      </p>
    ),
  },
  {
    title: "Vento",
    content: (
      <p>
        Velocidade e direção reais a 10m de altura. A direção indica de onde o vento
        sopra (ex: "L" = vindo do Leste) — convenção meteorológica padrão.
      </p>
    ),
  },
  {
    title: "Nascer e Pôr do Sol / Nascer da Lua",
    content: (
      <>
        <p>
          De dia, o arco mostra o Sol de hoje e a linha de baixo, a Lua; depois do pôr do Sol o card
          vira "Nascer da Lua" e o arco passa a mostrar a Lua daquela noite, na fase real.
        </p>
        <p>
          A Lua nasce cerca de 50 minutos mais tarde a cada dia — só na Lua cheia ela nasce logo
          depois do pôr do Sol. Horários calculados pela astronomia (Astronomy Engine, conferidos com
          o Observatório Naval dos EUA), no fuso da cidade.
        </p>
      </>
    ),
  },
  {
    title: "Estação do Ano",
    content: (
      <p>
        Estação vigente no Hemisfério Sul, pela data e hora exatas dos equinócios e solstícios de
        cada ano — não por um "dia 21" fixo. Dá para ver a estação de qualquer outra data.
      </p>
    ),
  },
  {
    title: "Fase da Lua",
    content: (
      <p>
        Fórmula astronômica determinística — mês sinódico real (29,53058867 dias), sem
        depender de API externa. O desenho mostra a Lua como é vista do Hemisfério Sul
        (crescente iluminada à esquerda). O intervalo é de quando essa fase começa e
        termina; dá para consultar qualquer data.
      </p>
    ),
  },
  {
    title: "Tábua de Maré",
    content: (
      <>
        <p>
          Calculada por harmônicos de maré reais e publicados (constantes
          TICON-4/NOAA) da estação de maré mais próxima. Só aparece para cidades a
          até ~80 km do mar; quando a estação fica a mais de 150 km, o card avisa que
          os horários são aproximados.
        </p>
        <p>
          O status (subindo/descendo/alta agora/baixa agora) compara a hora atual com
          os eventos de maré reais mais próximos.
        </p>
      </>
    ),
  },
  {
    title: "Neste Dia, Ano Passado",
    content: (
      <p>
        Clima real observado nesta mesma data, um ano atrás — via Open-Meteo Historical
        Weather API (ERA5), reanálise científica com dados reais de estações,
        satélites e boias oceânicas.
      </p>
    ),
  },
  {
    title: "Comparar Períodos",
    content: (
      <>
        <p>
          Chuva nas datas que você escolher, de três jeitos: contra o mesmo período do ano passado
          (dia a dia), entre dois períodos quaisquer (mês a mês) ou em vários anos. Abre pelo card
          "Comparar períodos" ou pelo botão "Comparar outras datas" de "Neste dia".
        </p>
        <p>
          Dado histórico real (ERA5/Copernicus) e previsão até 16 dias. Além desse horizonte o dia
          aparece como sem dado (barra cinza), nunca como zero. Os botões "Comparar" dos cards de
          Índice UV e Qualidade do Ar fazem o mesmo para essas medidas.
        </p>
      </>
    ),
  },
  {
    title: "Alerta de Arboviroses",
    content: (
      <p>
        Fonte: <strong>InfoDengue</strong> (Fiocruz/FGV/Ministério da Saúde), via o
        SINAN — sistema oficial de notificação usado por todas as secretarias de saúde
        do Brasil. Nem todo município tem cobertura ativa.
      </p>
    ),
  },
  {
    title: "Alertas Personalizados",
    content: (
      <p>
        Você define limites (chuva, UV, calor, frio); o app compara com a previsão da
        cidade aberta a cada carregamento e avisa dentro da tela se ultrapassar. Esses
        avisos não viram notificação push.
      </p>
    ),
  },
  {
    title: "Notificações Push",
    content: (
      <p>
        Valem para o aparelho em que você ativou (desativar num aparelho não mexe nos
        outros). Chega como notificação o alerta oficial novo do INMET para as suas
        cidades favoritas — conferido a cada 30 minutos — e os comunicados da
        administração. Ao tocar em "Sair", o aparelho para de receber os avisos da conta.
      </p>
    ),
  },
  {
    title: "Notícias sobre o Clima",
    content: (
      <p>
        Manchetes reais via <strong>NewsData.io</strong>. Sem notícia da cidade,
        amplia para o estado e depois o Brasil — sempre indicado no título.
      </p>
    ),
  },
  {
    title: "Cidades Favoritas",
    content: (
      <p>
        Até 6 cidades salvas na sua conta para trocar com um toque. Ficam guardadas no seu cadastro
        (nome e coordenadas) e também servem para os alertas por notificação.
      </p>
    ),
  },
  {
    title: "Minha Conta",
    content: (
      <p>
        No ícone de pessoa, no topo: o e-mail da conta, sair, reler os Termos e privacidade, o
        contato do encarregado de dados e "Excluir minha conta", que apaga o cadastro e os dados
        guardados para sempre.
      </p>
    ),
  },
  {
    title: "Publicidade",
    content: (
      <p>
        Anúncios inseridos pela administração, sempre identificados como conteúdo
        publicitário — nunca misturados com dado meteorológico.
      </p>
    ),
  },
];

export function HelpGuideModal({ onClose }: { onClose: () => void }) {
  return (
    <Dialog
      onClose={onClose}
      labelledBy="guia-titulo"
      sheet
      className="rounded-t-3xl sm:rounded-3xl flex flex-col animate-fade-in"
    >
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2">
          <HelpCircle className="w-5 h-5" aria-hidden="true" />
          <h2 id="guia-titulo" className="font-bold text-base">
            Como funciona cada card
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="rounded-full p-2 -m-1 text-white/70 hover:bg-white/10"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-labelledby="guia-titulo"
        className="info-popover-content overflow-y-auto min-h-0 p-4 flex flex-col gap-4"
      >
        {SECTIONS.map((s) => (
          <section key={s.title}>
            <h3 className="font-semibold text-sm mb-1">{s.title}</h3>
            <div className="text-sm leading-relaxed flex flex-col gap-1.5 text-white/75">{s.content}</div>
          </section>
        ))}
        <p className="text-xs pt-2 border-t border-white/10 text-white/65">
          Nenhum dado deste app é fabricado — cada informação vem de uma fonte pública real e
          verificável. Lista completa das fontes no rodapé da tela.
        </p>
      </div>
    </Dialog>
  );
}
