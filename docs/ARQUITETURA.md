# ValidaSENAI — Arquitetura, stack e mapa de telas

Aplicação web para professores avaliarem trabalhos acadêmicos com base nas **normas ABNT** e no
**Manual de normalização de trabalhos acadêmicos — Ensino Superior SENAI-SP (março/2023)**.

## 1. Visão geral

```
┌───────────────────────────── Navegador do professor ─────────────────────────────┐
│  web/  (React + Vite)                                                             │
│   Início · Trabalho individual · Comparar turma · Acervo de fontes · Critérios    │
│        │                                                                          │
│        ├── lib/engine.js ── tenta a API ──► modo "servidor"                       │
│        │                  └─ sem API ───► modo "navegador": roda o MESMO motor    │
│        │                                   (@validasenai/core) no próprio browser │
└────────┼──────────────────────────────────────────────────────────────────────────┘
         │ HTTP (multipart)
┌────────▼──────────────── server/ (Node.js + Express) ─────────────────────────────┐
│  /api/analises/individual   /api/analises/turma   /api/acervo   /api/saude       │
│  Arquivos processados em memória (nada é gravado), limite de tamanho por arquivo │
│        │                                                                          │
│        ├── @validasenai/core  (motor isomórfico, 100% local e determinístico)     │
│        │     extract/  docx.js (OOXML via JSZip) · pdf.js (pdf.js, medição)       │
│        │     text.js   segmentação: títulos, resumo, corpo, referências           │
│        │     analysis/ conformity · similarity · web · ai · improvements          │
│        │               findings (apontamentos numerados, com página e trecho)     │
│        │     locate.js página/trecho/retângulo de cada apontamento                │
│        │     annotate/ pdf.js (pdf-lib: PDF anotado + relatório) · docx.js        │
│        │               (comentários do Word) — também rodam no navegador          │
│        │     profiles.js  regras do Manual SENAI-SP por tipo de trabalho          │
│        │                                                                          │
│        └── providers/  (INTEGRAÇÕES EXTERNAS, opcionais)                          │
│              braveSearch.js  busca de trechos na internet (chave de API)          │
│              llmReviewer.js  2ª opinião sobre uso de IA (serviço HTTP seu)        │
└───────────────────────────────────────────────────────────────────────────────────┘
```

### Stack recomendado

| Camada | Escolha | Por quê |
|---|---|---|
| Frontend | React 18 + Vite, CSS próprio (sem framework de UI) | Leve, fácil de manter por equipes de TI escolares, build estático |
| Motor de análise | JavaScript puro (ESM) compartilhado entre Node e navegador | Uma única implementação das regras; permite modo offline/privado |
| Leitura de DOCX | JSZip + leitura do XML (cascata de estilos do Word) | Valores **exatos** de margens, fonte, entrelinha e recuos |
| Leitura de PDF | pdf.js (Mozilla) | Posição e fonte de cada linha → margens/entrelinha **medidas** |
| Backend | Node.js 20+ e Express | Mesmo idioma do motor; upload multipart com `multer` em memória |
| Testes | `node:test` (motor e API) + Playwright (ponta a ponta) | Sem dependências pesadas |
| Evolução sugerida | PostgreSQL (histórico de turmas), fila (BullMQ) para lotes grandes, SSO institucional | Quando sair do piloto |

## 2. O que é local e o que depende de integração externa

| Funcionalidade | Onde roda | Tipo |
|---|---|---|
| Leitura de PDF/DOCX/TXT | local (servidor ou navegador) | determinístico |
| Formatação: papel, margens, fonte, tamanho, entrelinha, alinhamento, recuo, paginação | local | determinístico (DOCX exato; PDF estimado com tolerância) |
| Estrutura (capa, folha de rosto, resumo, abstract, sumário, introdução, desenvolvimento, conclusão, referências) | local | regras + heurística de detecção |
| Resumo (nº de palavras, parágrafo único) e palavras-chave (formato, 3 a 5) | local | determinístico |
| Numeração progressiva e destaque dos títulos | local | determinístico |
| Citações autor-data (maiúsculas, página em citação direta, recuo de 4 cm) e cruzamento com referências | local | regras |
| Referências (ordem alfabética, entrada, data, "Disponível em/Acesso em", formatação) | local | regras |
| Siglas, alíneas, ilustrações ("Figura N – Título" + "Fonte:") | local | heurística |
| Similaridade entre trabalhos da turma (shingles de 5 palavras, desconto do enunciado/modelo) | local | determinístico |
| Similaridade com o **acervo** da escola (apostilas, trabalhos anteriores) | local | determinístico |
| Busca de trechos **na internet** | **externa** — Brave Search API (`BRAVE_SEARCH_API_KEY`) | depende de serviço pago/limitado |
| Estimativa de uso de IA — heurística estilométrica (6 sinais explicados) | local | heurística transparente |
| Estimativa de uso de IA — 2ª opinião por modelo/detector | **externa** — `LLM_REVIEWER_URL` (adaptador genérico) | depende de serviço |
| Página e trecho de cada apontamento (PDF: posição real de cada linha; DOCX: paginação gravada pelo Word ou estimada ±1) | local | determinístico |
| Trabalho anotado para baixar (PDF com destaques e números; DOCX com comentários) e relatório em PDF | local, no navegador | determinístico |
| Paráfrases elaboradas (comparação semântica) | **externa** (próximo passo: embeddings) | não implementado |

O relatório sempre mostra o estado de cada provedor ("Ativo", "Requer integração"), para o
professor saber exatamente o que foi e o que não foi verificado.

## 3. Regras extraídas do Manual SENAI-SP

Todas estão em `core/src/profiles.js` (valores) e `core/src/analysis/conformity.js` (verificações),
com a seção do Manual anotada em cada item. Três perfis:

- **TCC / Monografia** — Arial 12; entrelinha 1,5; margens 3/3/2/2 cm; recuo 1,25 cm; justificado;
  paginação no canto superior direito, contada desde a folha de rosto e exibida a partir da Introdução;
  resumo de 150 a 500 palavras; títulos sem indicativo centralizados.
- **Artigo científico** — Calibri 12; espaçamento simples em todo o artigo; 10 a 30 páginas;
  resumo de 100 a 250 palavras; todas as páginas numeradas; títulos sem indicativo à esquerda.
- **Trabalho/relatório de disciplina** — formatação do Manual, estrutura simplificada
  (introdução, desenvolvimento, conclusão, referências).

Observação: a NBR 10520 foi revisada em 2023 e passou a aceitar o sobrenome em maiúsculas e
minúsculas dentro dos parênteses; o Manual (mar./2023) segue a versão de 2002, adotada como padrão.

## 4. Mapa de telas e componentes

```
Início (#inicio)
 ├─ Cartão "Analisar trabalho individual"  ─► Trabalho individual
 ├─ Cartão "Comparar turma (mesmo tema)"   ─► Comparar turma
 ├─ Como funciona (3 passos)
 └─ Local × integração externa

Trabalho individual (#individual)
 ├─ Dropzone (PDF/DOCX)  ·  Seletor de perfil (TCC, Artigo, Atividade)  ·  Exemplos
 └─ Relatório
     ├─ Cabeçalho: arquivo, perfil, páginas · [Exportar PDF] [Copiar resumo] [Nova análise]
     ├─ KPIs: anel de conformidade · % semelhança com fontes · indicador de IA (faixa)
     ├─ Analisar no próprio trabalho: [Baixar trabalho anotado (.pdf/.docx)] [Baixar relatório em PDF],
     │     legenda de cores, escolher o que incluir (conformidade, plágio, IA)
     ├─ Abas fixas: Por página | Conformidade | Plágio | Uso de IA | Plano de melhorias | Resumo
     ├─ Por página: apontamentos numerados agrupados por página (e os que valem para o trabalho todo)
     ├─ Conformidade: barras por categoria, filtros, lista de itens
     │     (ícone de status, critério, dica "?" com a seção do Manual,
     │      Encontrado × Esperado, Onde: nº do apontamento + páginas, ocorrências com
     │      página, trecho e motivo, selo exato/estimado/heurístico)
     ├─ Plágio: estado dos provedores, aviso de cobertura, trechos com % e fonte/link
     ├─ Uso de IA: aviso de "apoio à decisão", régua 0–100, sinais com explicação e peso,
     │     vestígios de copiar/colar, parágrafos com mais sinais, estado do revisor externo
     ├─ Plano de melhorias: cartões por prioridade (O que foi encontrado | Como corrigir | Referência)
     └─ Resumo copiável (texto pronto para o sistema acadêmico)

Comparar turma (#turma)
 ├─ Dropzone múltipla · limiares (atenção / alta) · desconsiderar modelo comum · desconsiderar citações
 └─ Resultado
     ├─ Resumo: nº de trabalhos/pares, selos de alerta · [Copiar resumo] [Exportar PDF]
     ├─ Matriz (mapa de calor clicável, legenda com limiares)
     ├─ Ranking de pares (% , nível, interpretação: cópia, fonte comum ou modelo)
     └─ Lado a lado: textos com trechos iguais (amarelo) e comuns à turma (cinza),
        navegação trecho a trecho

Acervo de fontes (#acervo)  — cadastrar/remover apostilas, trabalhos anteriores, gabaritos
Critérios (#criterios)      — tabela TCC × Artigo com a seção do Manual de cada regra
```

## 5. API

| Método | Rota | Entrada | Saída |
|---|---|---|---|
| GET | `/api/saude` | — | versão e estado das integrações |
| GET | `/api/perfis` | — | perfis disponíveis |
| POST | `/api/analises/individual` | multipart `arquivo`, `perfil` | relatório completo (JSON) |
| POST | `/api/analises/turma` | multipart `arquivos[]`, `limiarAtencao`, `limiarAlta`, `ignorarCitacoes`, `ignorarModelo` | matriz, pares, id do lote |
| GET | `/api/analises/turma/:id/par?a=&b=` | — | textos e trechos coincidentes do par (lote expira em 2 h) |
| GET/POST/DELETE | `/api/acervo` | JSON/multipart | fontes do acervo local |

## 6. Privacidade (LGPD)

- Arquivos processados em memória e descartados; nenhum trabalho é gravado em disco.
- No modo navegador, nada sai do computador do professor.
- Integrações externas enviam **trechos** (busca web) ou o texto (revisor de IA) a terceiros:
  ative-as só com base legal e ciência da instituição.

## 7. Limitações conhecidas e próximos passos

1. PDF: margens/entrelinha são medidas (±0,3 cm); a margem inferior só é medida em páginas cheias.
2. DOCX: a página onde a numeração começa depende das seções do Word e é sinalizada para conferência.
3. Similaridade lexical não pega paráfrases elaboradas → adicionar embeddings (externo).
4. Estimativa de IA é heurística; calibrar com trabalhos reais da instituição.
5. Notas de rodapé, sumário × títulos e lista de ilustrações ainda não são verificados.
7. DOCX: sem a paginação gravada pelo Word (`w:lastRenderedPageBreak`), a página de cada apontamento é
   estimada pelo volume de texto e pelas quebras de página (±1); no PDF anotado, o destaque de um trecho
   dentro da linha usa a métrica da fonte (pode deslocar alguns milímetros em fontes muito diferentes).
6. Persistência (histórico por turma, devolutivas) e login institucional.
