# Patch — busca, tendência, comparar datas, radar de chuva

Não tenho acesso de leitura ao seu repositório GitHub nesta sessão (a
conta GitHub não está conectada aqui), então não consegui puxar o código
ao vivo para editar diretamente. Este patch foi construído e
**typecheckado (`tsc --noEmit`) com sucesso** contra a versão mais
recente destes mesmos arquivos que eu tinha disponível deste projeto —
mas você precisa aplicar por cima do seu repositório real e testar antes
de assumir que bate 100%.

## Como aplicar

Copie os arquivos abaixo para as mesmas pastas no seu projeto,
substituindo os existentes:

- `src/components/WeatherHero.tsx` (MODIFICADO)
- `src/components/OnThisDayCard.tsx` (MODIFICADO)
- `src/components/SimpleBarChart.tsx` (MODIFICADO — só adiciona props
  opcionais `maxOverride`, `selectedIndex`, `onBarClick`; não quebra
  quem já usa o componente sem elas, ex: `CustomPeriodExplorer.tsx`)
- `src/components/HomeScreen.tsx` (MODIFICADO — só a import do
  `RainRadarMapCard` e a linha que o renderiza abaixo do `WeatherHero`)
- `src/components/PeriodComparison.tsx` (NOVO)
- `src/components/RainRadarMapCard.tsx` (NOVO)
- `package.json` (MODIFICADO — adiciona `leaflet` e `@types/leaflet`;
  se seu `package.json` real já tem mais dependências que este, apenas
  acrescente as duas linhas de `leaflet`/`@types/leaflet` nele em vez de
  sobrescrever o arquivo inteiro)

Depois:
```
npm install
npm run build   # ou npm run lint (tsc --noEmit) pra conferir antes
```

## O que mudou, por item pedido

1. **Campo "Buscar outra cidade" pequeno** — o botão que abre a busca
   agora é uma pílula com fundo (`glass`), 44px de altura mínima (alvo
   de toque adequado) e ícone/texto maiores. O campo de input, quando
   aberto, também ficou com fonte e padding maiores.

2. **Card "Tendência de Agora" pouco explicativo** — além do
   mini-gráfico (que já tinha marcadores de mín/máx), adicionei uma
   frase em português simples acima do gráfico, tipo "Vai esquentar até
   15h (+4°)" ou "Vai esfriar até 18h (−3°)", calculada a partir do
   mesmo dado real de `weather.hourly` — nenhum valor inventado.

3. **"Comparar outras datas" no card "Neste dia em..."** — novo link
   dentro do `OnThisDayCard`. Ao clicar, abre inline o novo componente
   `PeriodComparison`, com dois seletores de intervalo de datas
   (Período A / Período B, livres — o exemplo padrão já vem preenchido
   como jan–jun do ano passado vs jan–jun deste ano, igual ao seu
   exemplo). Ele chama o endpoint que já existe,
   `/api/date-range-weather`, uma vez pra cada período (nenhuma rota
   nova no backend foi necessária), agrega os dias reais retornados por
   mês, e mostra dois gráficos de barra (um por período, na mesma
   escala pra dar pra comparar visualmente). Clicar numa barra mostra a
   lista de dias daquele mês com chuva registrada e o mm exato —
   também a partir do mesmo dado real já buscado, sem chamada extra.
   Meses sem previsão real disponível (além de ~16 dias no futuro)
   aparecem como barra cinza "sem dado", nunca como zero.

4. **Card de mapa de chuva abaixo de "Tendência de Agora"** — novo
   `RainRadarMapCard`, renderizado logo abaixo do `WeatherHero` no
   `HomeScreen`. Usa Leaflet + mapa base OpenStreetMap/CARTO e overlay
   de radar real do **RainViewer** (`api.rainviewer.com`), que agrega
   radares meteorológicos reais com cobertura no Brasil — gratuito, sem
   chave. Tem play/pause pra ver os últimos quadros de radar e um slider
   pra navegar manualmente. Deixei explícito no rodapé do card que isso
   é radar agregado por terceiro (RainViewer), não a rede de estações do
   INMET nem o visualizador oficial do INMET — ver item 5 abaixo sobre
   por que não usei a API do INMET diretamente pra isso.

## Itens 5 e 6 — o que descobri sobre as fontes do INMET

- **`wis2bra.inmet.gov.br/oapi` (WIS2 / OGC API - EDR)**: é real e
  existe, mas é a API do INMET pro sistema novo de troca de dados da
  OMM (WIS2.0) — expõe principalmente alertas CAP e metadados de
  descoberta (ex: o dataset "DAYCLI", valores diários por estação),
  não uma consulta simples "chuva do dia X na cidade Y". Não é
  fabricado nem inútil, mas dá muito mais trabalho de engenharia pra
  virar um card simples do que a alternativa que você já tinha
  preparado no zip (ver abaixo) — por isso não usei ela diretamente
  agora.
- **`github.com/Felipeandradee/INMET-API-REST`**: é um projeto pequeno
  (3 commits, sem documentação além do nome), não achei nada
  reaproveitável nele. Não incorporei.
- **`inmet-api-front.vercel.app`**: o robots.txt do site bloqueou minha
  ferramenta de leitura automática, então não consegui inspecionar a
  fundo o que ele faz por trás (parece ligado a imagens de
  satélite/parâmetros do INMET). Por não conseguir confirmar como os
  dados são obtidos nem se são de uso livre, preferi não tentar
  replicá-lo às cegas — usei o RainViewer no lugar, que eu consigo
  verificar que é real, público e sem chave.

## Bônus: pasta `inmet-historico-opcional/`

É exatamente o conteúdo do `inmet-integracao.zip` que você anexou —
chuva diária OBSERVADA por estação automática do INMET, direto dos
arquivos históricos oficiais (`portal.inmet.gov.br/dadoshistoricos`),
sem token. **Não fiz nenhuma alteração nele nem liguei ele nas telas** —
os dados só existem depois que você rodar o GitHub Action dele pelo
menos uma vez (ele baixa e processa os ZIPs anuais do INMET, várias
dezenas de MB, por isso roda no Actions e não numa function). Ligar isso
como fonte oficial do "Comparar outras datas" no lugar do Open-Meteo
seria um passo seguinte natural, mas exige você ativar permissão de
escrita do Actions no repositório e rodar o workflow manualmente uma
vez primeiro — instruções completas dentro de
`inmet-historico-opcional/LEIA-ME.md`. Prefiro não prometer que está
"funcionando" antes disso realmente rodar com dados reais.
