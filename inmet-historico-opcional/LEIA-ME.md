# Integração INMET — chuva observada por estação (sem token)

Pacote tirado do Agro Gestão (29/09/2026). Traz a chuva diária OBSERVADA das
estações automáticas do INMET a partir dos arquivos anuais oficiais e
gratuitos: https://portal.inmet.gov.br/dadoshistoricos

## Arquivos

| Arquivo | Papel | Obrigatório |
|---|---|---|
| `.github/workflows/inmet-chuva.yml` | Tarefa semanal (segunda, 07:00 de Brasília) no GitHub Actions: baixa o ZIP do ano, gera os JSON e faz commit | Sim |
| `scripts/atualiza-inmet-chuva.ts` | Lê os CSV extraídos e grava `public/dados/inmet-chuva/<ano>/<codigo>.json` + `estacoes.json` | Sim |
| `shared/inmetHistorico.ts` | Leitura do CSV do INMET e soma da chuva por dia local (só dias com as 24 leituras) | Sim |
| `shared/inmetHistorico.test.ts` | Testes (Vitest) | Recomendado |
| `functions/api/climate-price-chart.ts` | EXEMPLO de consumo (Cloudflare Pages Function): acha a estação mais próxima (até 150 km) e lê os JSON. Também tem a parte de preço do Agro Gestão — aproveite só o que for de clima | Referência |
| `src/components/GraficoPrecoClima.tsx` | EXEMPLO de gráfico (React + Recharts) | Referência |

## Como implantar no outro aplicativo

1. Copie os arquivos mantendo as pastas. Se a estrutura for outra, ajuste:
   - no workflow, o caminho `public/dados/inmet-chuva` (duas vezes) e o do script;
   - no script, a constante `SAIDA` e o import de `../shared/inmetHistorico`.
2. Precisa de Node 22 e `tsx` (`npm i -D tsx`); o workflow roda `npm ci`, então o
   projeto precisa de `package-lock.json`.
3. No GitHub: Settings → Actions → General → Workflow permissions →
   "Read and write permissions" (o workflow faz commit dos dados).
4. Rode uma vez à mão: Actions → "Atualiza chuva observada do INMET" → Run workflow
   (anos vazio = ano atual + até 3 anteriores que faltarem).
5. A pasta `public/dados/inmet-chuva/` é publicada como arquivo estático pelo
   host (Cloudflare Pages, Vercel, Netlify...). O app lê
   `/dados/inmet-chuva/estacoes.json` e `/dados/inmet-chuva/<ano>/<codigo>.json`.

## Pontos importantes (aprendidos na prática)

- **User-Agent obrigatório:** o portal do INMET derruba a conexão ("Connection
  reset") de quem não se identifica como navegador. O workflow já manda o
  User-Agent e repete em erro de conexão (`--retry-all-errors`).
- **Atraso:** o INMET atualiza o arquivo do ano corrente ~1 vez por mês; os dias
  mais recentes não existem ainda. Não invente dado para eles — mostre "sem
  medição" ou use outra fonte identificada (o exemplo usa Open-Meteo só nos dias
  sem medição completa, com a fonte indicada).
- **Sem token:** a API de estações do INMET (`apitempo`) exige token, sem
  procedimento público. `INMET_TOKEN` no exemplo é OPCIONAL; nada aqui depende dele.
- **Dia local:** as leituras vêm em UTC; o script soma pelo dia local de cada UF
  (`offsetDaUf`). Dia com leitura faltando não entra (não vira zero).
- **Proteção:** se um ano vier com menos de 50 estações, o script falha em vez de
  sobrescrever dados bons (`MINIMO_ESTACOES`).
- Cada ZIP anual tem dezenas de MB: por isso roda no GitHub Actions, não numa
  função serverless.

## Testar
```
npx vitest run shared/inmetHistorico.test.ts
```
Nenhum segredo ou chave está incluído neste pacote.
