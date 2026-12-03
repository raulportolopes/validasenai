/**
 * Estimativa de uso de IA na redação — HEURÍSTICA LOCAL + adaptador opcional.
 *
 * Não existe detector de IA confiável o bastante para servir de prova. Este
 * módulo calcula sinais estilométricos transparentes (cada um com explicação)
 * e os combina num indicador de 0 a 100. O resultado é um APOIO à decisão do
 * professor, nunca uma conclusão. Um provedor externo (ex.: modelo de
 * linguagem) pode ser plugado via `revisorExterno` para uma segunda opinião.
 */
import { splitSentences, words, stripAccents } from '../text.js'

export const MARCADORES = [
  'alem disso', 'vale ressaltar', 'vale destacar', 'e importante destacar', 'e importante ressaltar', 'e fundamental',
  'e crucial', 'desempenha um papel', 'papel fundamental', 'papel crucial', 'no cenario atual', 'no contexto atual',
  'nesse sentido', 'nesse contexto', 'dessa forma', 'desta forma', 'em suma', 'em resumo', 'em sintese', 'por fim',
  'ademais', 'outrossim', 'cabe destacar', 'cabe ressaltar', 'de maneira geral', 'de forma significativa',
  'significativamente', 'abordagem holistica', 'holistic', 'sinergia', 'robusto', 'robusta', 'abrangente',
  'potencializar', 'fomentar', 'alavancar', 'otimizar', 'jornada', 'mergulhar', 'em constante evolucao',
  'cada vez mais', 'ampla gama', 'uma serie de', 'nao apenas', 'mas tambem', 'em ultima analise', 'em conclusao',
  'garantindo', 'promovendo', 'contribuindo para', 'tornando-se', 'ao longo deste', 'neste trabalho, exploramos',
]
export const ARTEFATOS = [
  [/\*\*[^*]+\*\*/, 'marcação de negrito em Markdown (**texto**)'],
  [/^#{1,4}\s/m, 'títulos em Markdown (#)'],
  [/como (um )?modelo de linguagem|como uma ia|as an ai/i, 'frase típica de assistente de IA'],
  [/claro!? aqui est[aá]|espero ter ajudado|posso ajudar com mais/i, 'frase de resposta de chatbot'],
  [/\[(inserir|insira|nome|autor|data)[^\]]*\]/i, 'marcadores de preenchimento ("[inserir ...]")'],
  [/chatgpt|gemini|copilot|claude/i, 'menção a ferramenta de IA'],
]
const ABERTURAS = /^(al[eé]m disso|dessa forma|desta forma|nesse sentido|nesse contexto|por fim|ademais|assim|portanto|em suma|em resumo|contudo|entretanto|no entanto|consequentemente)\b/i

const mean = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1)
const cv = (a) => {
  if (a.length < 2) return null
  const m = mean(a)
  return Math.sqrt(mean(a.map((x) => (x - m) ** 2))) / (m || 1)
}
const clamp = (x) => Math.max(0, Math.min(1, x))

function signals(text, paragraphs) {
  const sents = splitSentences(text)
  const ws = words(text)
  const n = ws.length || 1
  const norm = stripAccents(text.toLowerCase())
  const per1000 = (c) => (c / n) * 1000

  const lens = sents.map((s) => words(s).length)
  const sentCv = cv(lens)
  const markerHits = []
  for (const m of MARCADORES) {
    const c = norm.split(m).length - 1
    if (c) markerHits.push([m, c])
  }
  const markerCount = markerHits.reduce((s, [, c]) => s + c, 0)
  const parLens = paragraphs.map((p) => words(p).length).filter((x) => x >= 20)
  const parCv = cv(parLens)
  const openers = sents.filter((s) => ABERTURAS.test(s)).length
  const numbers = (text.match(/\b\d+([.,]\d+)?\s*(%|cm|mm|kg|m|h|min|r\$)?/gi) || []).length
  const firstPerson = (norm.match(/\b(eu|meu|minha|nosso|nossa|realizamos|observamos|percebi|percebemos|fizemos|fiz)\b/g) || []).length
  const cites = (text.match(/\([^()]*\d{4}[^()]*\)/g) || []).length
  const triads = (text.match(/\b\p{L}+,\s\p{L}+(\s\p{L}+)?\s(e|ou)\s\p{L}+/gu) || []).length
  const artefatos = ARTEFATOS.filter(([re]) => re.test(text)).map(([, d]) => d)

  const list = [
    {
      id: 'variacao_frases', nome: 'Variação no tamanho das frases', peso: 0.22,
      valor: sentCv == null ? null : Math.round(sentCv * 100) / 100,
      escore: sentCv == null ? null : clamp((0.62 - sentCv) / 0.32),
      explicacao: 'Pessoas alternam frases curtas e longas; textos gerados tendem a frases de tamanho parecido (baixa variação).',
      leitura: sentCv == null ? 'Frases insuficientes.' : sentCv < 0.38 ? 'Variação baixa: ritmo bastante uniforme.' : sentCv < 0.55 ? 'Variação moderada.' : 'Variação alta, típica de escrita humana.',
    },
    {
      id: 'expressoes', nome: 'Expressões e conectivos típicos de texto gerado', peso: 0.25,
      valor: Math.round(per1000(markerCount) * 10) / 10,
      escore: clamp(per1000(markerCount) / 9),
      explicacao: 'Algumas expressões ("além disso", "vale ressaltar", "desempenha um papel crucial", "em suma") aparecem com frequência acima do normal em textos de IA.',
      leitura: `${markerCount} ocorrência(s) (${(Math.round(per1000(markerCount) * 10) / 10).toString().replace('.', ',')} por mil palavras).`,
      exemplos: markerHits.sort((a, b) => b[1] - a[1]).slice(0, 6).map(([m, c]) => `“${m}” ×${c}`),
    },
    {
      id: 'uniformidade_paragrafos', nome: 'Uniformidade dos parágrafos', peso: 0.12,
      valor: parCv == null ? null : Math.round(parCv * 100) / 100,
      escore: parCv == null || parLens.length < 4 ? null : clamp((0.5 - parCv) / 0.32),
      explicacao: 'Textos gerados costumam ter parágrafos de tamanho muito semelhante.',
      leitura: parCv == null || parLens.length < 4 ? 'Parágrafos insuficientes.' : parCv < 0.25 ? 'Parágrafos muito parecidos em extensão.' : 'Extensão dos parágrafos variada.',
    },
    {
      id: 'aberturas', nome: 'Frases iniciadas por conectivos', peso: 0.13,
      valor: sents.length ? Math.round((openers / sents.length) * 100) : null,
      escore: sents.length ? clamp((openers / sents.length - 0.06) / 0.18) : null,
      explicacao: 'Abrir muitas frases com "Além disso", "Dessa forma", "Nesse sentido" é um padrão comum de textos gerados.',
      leitura: `${openers} de ${sents.length} frases.`,
    },
    {
      id: 'marcas_autoria', nome: 'Marcas de autoria e contexto concreto', peso: 0.18,
      valor: Math.round(per1000(numbers + firstPerson + cites) * 10) / 10,
      escore: clamp(1 - per1000(numbers + firstPerson + cites) / 18),
      explicacao: 'Trabalhos autorais costumam trazer dados, medições, datas, citações e relatos da própria prática; textos genéricos têm poucas dessas marcas.',
      leitura: `${numbers} dado(s) numérico(s), ${cites} citação(ões) e ${firstPerson} marca(s) de 1ª pessoa.`,
    },
    {
      id: 'enumeracoes', nome: 'Enumerações em trio ("X, Y e Z")', peso: 0.1,
      valor: Math.round(per1000(triads) * 10) / 10,
      escore: clamp(per1000(triads) / 10),
      explicacao: 'Listas de três itens em sequência são um recurso de estilo frequente em textos gerados.',
      leitura: `${triads} ocorrência(s).`,
    },
  ]
  return { list, artefatos, nSents: sents.length, nWords: ws.length }
}

export async function estimateAI(text, { paragraphs = null, revisorExterno = null } = {}) {
  const paras = paragraphs || text.split(/\n{2,}/)
  const { list, artefatos, nWords } = signals(text, paras)
  const valid = list.filter((s) => s.escore != null)
  const wsum = valid.reduce((s, x) => s + x.peso, 0) || 1
  let base = valid.reduce((s, x) => s + x.peso * x.escore, 0) / wsum
  if (artefatos.length) base = Math.min(1, base + 0.35)
  let indicador = Math.round(base * 100)

  // Trechos com maior concentração de sinais (por parágrafo)
  const destaques = paras
    .filter((p) => words(p).length >= 40)
    .map((p) => {
      const s = signals(p, [p]).list.filter((x) => x.escore != null && x.id !== 'uniformidade_paragrafos')
      const w = s.reduce((a, x) => a + x.peso, 0) || 1
      return { trecho: p.length > 420 ? p.slice(0, 417) + '…' : p, indicador: Math.round((s.reduce((a, x) => a + x.peso * x.escore, 0) / w) * 100) }
    })
    .sort((a, b) => b.indicador - a.indicador)
    .slice(0, 3)
    .filter((d) => d.indicador >= 45)

  let externo = { status: 'nao_configurado', observacao: 'Segunda opinião por modelo de linguagem não configurada (integração externa opcional).' }
  if (revisorExterno) {
    try {
      externo = { status: 'ativo', ...(await revisorExterno(text)) }
      if (typeof externo.indicador === 'number') indicador = Math.round(indicador * 0.6 + externo.indicador * 0.4)
    } catch (e) {
      externo = { status: 'erro', observacao: String(e.message || e) }
    }
  }

  const inconclusivo = nWords < 250
  const faixa = inconclusivo ? 'inconclusivo' : indicador >= 65 ? 'elevado' : indicador >= 35 ? 'moderado' : 'baixo'
  return {
    indicador: inconclusivo ? null : indicador,
    faixa,
    confianca: nWords < 600 ? 'baixa' : nWords < 1500 ? 'média' : 'moderada',
    palavrasAnalisadas: nWords,
    sinais: list,
    artefatos,
    destaques,
    externo,
    metodo: 'Heurística estilométrica local (6 sinais ponderados + artefatos de copiar/colar).',
    aviso: 'Indicador de apoio à decisão do professor, não uma prova. Textos técnicos, revisados por corretores ou escritos por quem domina o tema podem ter sinais parecidos. Use o resultado para conversar com o aluno (ex.: pedir que explique o raciocínio ou mostre rascunhos).',
  }
}
