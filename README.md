# ValidaSENAI

Análise automatizada de trabalhos acadêmicos para professores: conformidade com **ABNT + Manual
SENAI-SP**, similaridade com fontes, comparação entre alunos da mesma turma, indicador de uso de IA
e plano de melhorias pronto para feedback.

Arquitetura, mapa de telas e decisões: [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

## Link online (GitHub Pages)

A cada envio para a branch `main`, o GitHub Actions roda os testes, compila a interface e publica em
`https://raulportolopes.github.io/validasenai/`. Nessa versão não há servidor: a análise roda no
navegador de cada professor e os arquivos dos alunos não são enviados a lugar nenhum. A busca de
plágio na internet e o revisor de IA externo exigem a versão com servidor (abaixo).

Para ativar (uma vez): no repositório, **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Como rodar

Requisitos: Node.js 20 ou superior. Para regenerar os exemplos: Python 3 com `python-docx` e LibreOffice.

```bash
npm install          # instala core, server e web (workspaces)
npm run dev          # API em http://localhost:3001 e interface em http://localhost:5173
```

Produção (uma única porta, a API também serve a interface):

```bash
npm start            # compila a interface e sobe http://localhost:3001
```

Só a interface, sem servidor (o motor roda no navegador, nada é enviado):

```bash
npm run build --workspace web   # abra web/dist com qualquer servidor estático
```

Testes:

```bash
npm test             # motor (core) e API (server), com os documentos de exemplo
npm run samples      # regenera samples/out e os exemplos usados na interface
```

## Apontamentos com página e trabalho anotado

Todo apontamento do relatório é numerado e indica **onde ocorre** (página e trecho). A aba
**Por página** lista o que há em cada página do trabalho. No topo do relatório, o painel
**Analisar no próprio trabalho** baixa o arquivo do aluno com as marcações:

- **PDF anotado**: trechos destacados em cores (vermelho = não conforme, amarelo = parcial,
  laranja = semelhança com fonte, lilás = indicador de IA), barra na margem para problemas do
  parágrafo inteiro, o número de cada apontamento na margem, comentário em cada destaque (Adobe
  Reader, Edge, Firefox) e páginas de resumo no final com a explicação de cada número.
- **DOCX anotado**: comentários do Word em cada parágrafo apontado; o texto do aluno não é alterado.
- **Relatório em PDF**: só a lista de apontamentos com as páginas (útil para arquivar).

Os arquivos são gerados no navegador do professor (nada é enviado). No PDF, a página é a do
arquivo; no DOCX, que não guarda a paginação, a página é estimada (±1) e indicada com "≈".

## Integrações externas (opcionais)

Copie `server/.env.example` para variáveis de ambiente do servidor:

| Variável | Efeito |
|---|---|
| `BRAVE_SEARCH_API_KEY` | Ativa a busca de trechos na internet (plágio web) |
| `LLM_REVIEWER_URL` / `LLM_REVIEWER_TOKEN` | Ativa a 2ª opinião sobre uso de IA (serviço HTTP que recebe `{texto}` e devolve `{indicador, observacao}`) |

Sem elas, tudo funciona com as verificações locais, e o relatório informa o que não foi verificado.

## Estrutura

```
core/     motor de análise (Node e navegador): extratores, regras, similaridade, IA, plano
server/   API Express, acervo local (server/data/corpus) e provedores externos
web/      interface React (Vite)
samples/  gerador de documentos de exemplo (TCC conforme, trabalho com problemas, turma)
docs/     arquitetura
```

## Ajustando as regras

O Manual permite convenções por curso/unidade. Valores (fonte, margens, entrelinha, limites do
resumo, estrutura obrigatória) ficam em `core/src/profiles.js`; cada verificação está em
`core/src/analysis/conformity.js`, com a seção do Manual indicada.
