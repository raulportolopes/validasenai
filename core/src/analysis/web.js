/**
 * Detecção de plágio / similaridade com fontes externas.
 *
 * O núcleo é um ORQUESTRADOR de provedores. Cada provedor implementa:
 *   { id, nome, tipo: 'local' | 'web', status: 'ativo' | 'nao_configurado',
 *     observacao?, verificar(frases: string[]) => Promise<Hit[]> }
 *
 * - `corpusLocal` (incluído): compara com textos que o professor cadastra
 *   (apostilas, trabalhos de anos anteriores, gabaritos). Roda localmente.
 * - Provedor web (ex.: Brave Search, no servidor): DEPENDE DE INTEGRAÇÃO
 *   EXTERNA e de chave de API. Sem chave, aparece como "não configurado".
 */
import { splitSentences, words } from '../text.js'
import { matchAgainstSources } from './similarity.js'

export function corpusLocalProvider(sources = []) {
  return {
    id: 'corpus-local',
    nome: 'Acervo local (materiais cadastrados)',
    tipo: 'local',
    status: sources.length ? 'ativo' : 'nao_configurado',
    observacao: sources.length ? `${sources.length} fonte(s) cadastrada(s).` : 'Nenhum material cadastrado no acervo.',
    async verificar(frases) {
      return matchAgainstSources(frases, sources)
    },
  }
}

/** Seleciona as frases mais "distintivas" para consultar em buscadores. */
export function candidateSentences(text, max = 12) {
  const sents = splitSentences(text).filter((s) => {
    const n = words(s).length
    return n >= 12 && n <= 60 && !/[“"]/.test(s) && !/\(\s*[A-ZÀ-Ú]+.*\d{4}/.test(s)
  })
  // prioriza frases longas, com vocabulário menos comum (palavras longas)
  const score = (s) => words(s).filter((w) => w.length >= 7).length + words(s).length * 0.2
  return sents.map((s, i) => ({ s, i, sc: score(s) })).sort((a, b) => b.sc - a.sc).slice(0, max).sort((a, b) => a.i - b.i).map((x) => x.s)
}

export async function checkExternalSimilarity(text, providers = []) {
  const frases = splitSentences(text).filter((s) => words(s).length >= 8)
  const totalWords = words(text).length || 1
  const relatorios = []
  const hits = []
  for (const p of providers) {
    if (p.status !== 'ativo') { relatorios.push({ id: p.id, nome: p.nome, tipo: p.tipo, status: p.status, observacao: p.observacao }); continue }
    try {
      const input = p.tipo === 'web' ? candidateSentences(text) : frases
      const r = await p.verificar(input)
      hits.push(...r.map((h) => ({ ...h, provedor: p.id })))
      relatorios.push({ id: p.id, nome: p.nome, tipo: p.tipo, status: 'ativo', observacao: p.observacao, consultas: input.length, ocorrencias: r.length })
    } catch (e) {
      relatorios.push({ id: p.id, nome: p.nome, tipo: p.tipo, status: 'erro', observacao: String(e.message || e) })
    }
  }
  // Deduplica por trecho mantendo a maior similaridade
  const byText = new Map()
  for (const h of hits) if (!byText.has(h.trecho) || byText.get(h.trecho).similaridade < h.similaridade) byText.set(h.trecho, h)
  const trechos = [...byText.values()].sort((a, b) => b.similaridade - a.similaridade)
  const palavrasSuspeitas = trechos.reduce((s, h) => s + words(h.trecho).length, 0)
  const webAtivo = relatorios.some((r) => r.tipo === 'web' && r.status === 'ativo')
  return {
    percentual: Math.min(100, Math.round((palavrasSuspeitas / totalWords) * 100)),
    trechos,
    provedores: relatorios,
    cobertura: webAtivo ? 'web+acervo' : relatorios.some((r) => r.status === 'ativo') ? 'somente-acervo' : 'indisponivel',
    aviso: webAtivo
      ? 'A busca na web consulta uma amostra das frases mais características do texto; ausência de ocorrências não garante originalidade.'
      : 'A busca na internet depende de integração externa (chave de API de um buscador). Sem ela, o texto é comparado apenas com o acervo local.',
  }
}
