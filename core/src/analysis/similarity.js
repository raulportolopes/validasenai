/**
 * Similaridade textual por "shingles" (sequências de N palavras).
 * Processamento 100% local e determinístico: serve tanto para comparar
 * trabalhos da mesma turma quanto para comparar um texto com fontes
 * (corpus local ou páginas obtidas por um provedor de busca web).
 */
import { stripAccents } from '../text.js'

const STOP = new Set('a o e de da do das dos em no na nos nas um uma uns umas para por com que se ao aos à às ou como mais mas é são foi ser'.split(' '))

/** Tokeniza preservando a posição de cada palavra no texto original. */
export function tokenize(text) {
  const toks = []
  const re = /[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu
  let m
  while ((m = re.exec(text))) toks.push({ w: stripAccents(m[0].toLowerCase()), start: m.index, end: m.index + m[0].length })
  return toks
}

function fnv(str) {
  let h = 0x811c9dc5
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) }
  return h >>> 0
}

/** Mapa hash -> posições (índice do primeiro token do shingle). */
export function shingles(toks, k = 5) {
  const map = new Map()
  for (let i = 0; i + k <= toks.length; i++) {
    const slice = toks.slice(i, i + k).map((t) => t.w)
    if (slice.every((w) => STOP.has(w))) continue
    const h = fnv(slice.join(' '))
    if (!map.has(h)) map.set(h, [])
    map.get(h).push(i)
  }
  return map
}

export function prepare(text, k = 5) {
  const toks = tokenize(text)
  return { text, toks, sh: shingles(toks, k), k, words: toks.length }
}

/** Remove trechos entre aspas (citações diretas legítimas) da comparação. */
export function stripQuotes(text) {
  return text.replace(/[“"][^”"]{20,800}[”"]/g, (s) => ' '.repeat(s.length))
}

/** Une posições de tokens cobertos em intervalos contínuos. */
function coveredRanges(positions, k) {
  const cover = [...new Set(positions)].sort((a, b) => a - b)
  const ranges = []
  for (const p of cover) {
    const last = ranges[ranges.length - 1]
    if (last && p <= last[1] + 1) last[1] = Math.max(last[1], p + k - 1)
    else ranges.push([p, p + k - 1])
  }
  return ranges
}

/**
 * Compara dois documentos preparados.
 * @param {Set<number>} common shingles comuns à turma (modelo/enunciado) que não contam como cópia
 */
export function comparePair(A, B, { common = new Set(), maxPassages = 40 } = {}) {
  let inter = 0, interCommon = 0
  const aPos = [], bPos = [], aPosCommon = [], bPosCommon = []
  for (const [h, pa] of A.sh) {
    const pb = B.sh.get(h)
    if (!pb) continue
    if (common.has(h)) { interCommon++; aPosCommon.push(...pa); bPosCommon.push(...pb); continue }
    inter++
    aPos.push(...pa); bPos.push(...pb)
  }
  const sizeA = [...A.sh.keys()].filter((h) => !common.has(h)).length || 1
  const sizeB = [...B.sh.keys()].filter((h) => !common.has(h)).length || 1
  const containA = inter / sizeA // quanto de A aparece em B
  const containB = inter / sizeB
  const union = sizeA + sizeB - inter
  const k = A.k
  const rangesA = coveredRanges(aPos, k)
  const rangesB = coveredRanges(bPos, k)

  // Pareia trechos de A e B pelo primeiro shingle em comum
  const passages = []
  for (const [s, e] of rangesA) {
    const seg = A.toks.slice(s, e + 1).map((t) => t.w)
    let match = null
    for (let i = s; i + k - 1 <= e && !match; i++) {
      const h = fnv(seg.slice(i - s, i - s + k).join(' '))
      const pb = B.sh.get(h)
      if (pb) {
        const bStart = pb[0] - (i - s)
        match = rangesB.find(([bs, be]) => pb[0] >= bs && pb[0] <= be) || [Math.max(0, bStart), pb[0] + k - 1]
      }
    }
    if (!match) continue
    passages.push({
      a: { start: A.toks[s].start, end: A.toks[Math.min(e, A.toks.length - 1)].end },
      b: { start: B.toks[match[0]].start, end: B.toks[Math.min(match[1], B.toks.length - 1)].end },
      palavras: e - s + 1,
    })
  }
  passages.sort((p, q) => q.palavras - p.palavras)
  const commonRangesA = coveredRanges(aPosCommon, k).map(([s, e]) => ({ start: A.toks[s].start, end: A.toks[Math.min(e, A.toks.length - 1)].end }))
  const commonRangesB = coveredRanges(bPosCommon, k).map(([s, e]) => ({ start: B.toks[s].start, end: B.toks[Math.min(e, B.toks.length - 1)].end }))
  const wordsA = rangesA.reduce((s, [a, b]) => s + (b - a + 1), 0)
  const wordsB = rangesB.reduce((s, [a, b]) => s + (b - a + 1), 0)
  return {
    similaridade: Math.round(Math.max(containA, containB) * 1000) / 10,
    jaccard: Math.round((inter / (union || 1)) * 1000) / 10,
    aEmB: Math.round(containA * 1000) / 10,
    bEmA: Math.round(containB * 1000) / 10,
    palavrasCoincidentesA: wordsA,
    palavrasCoincidentesB: wordsB,
    shinglesComuns: inter,
    shinglesModelo: interCommon,
    trechos: passages.slice(0, maxPassages),
    trechosModelo: { a: commonRangesA, b: commonRangesB },
  }
}

export const DEFAULT_THRESHOLDS = { atencao: 30, alta: 60 }

export function classify(pct, t = DEFAULT_THRESHOLDS) {
  if (pct > t.alta) return 'alta'
  if (pct > t.atencao) return 'atencao'
  return 'ok'
}

/**
 * Matriz de similaridade de uma turma.
 * @param {Array<{id:string,nome:string,texto:string}>} docs
 */
export function similarityMatrix(docs, opts = {}) {
  const k = opts.k || 5
  const thresholds = { ...DEFAULT_THRESHOLDS, ...(opts.limiares || {}) }
  const prepared = docs.map((d) => prepare(opts.ignorarCitacoes === false ? d.texto : stripQuotes(d.texto), k))

  // Shingles presentes em boa parte da turma = enunciado/modelo/estrutura do tema
  const freq = new Map()
  for (const p of prepared) for (const h of p.sh.keys()) freq.set(h, (freq.get(h) || 0) + 1)
  const ratio = opts.limiteModelo ?? 0.5
  const minDocs = Math.max(3, Math.ceil(docs.length * ratio))
  const common = new Set()
  if (docs.length >= 3 && opts.ignorarModelo !== false) for (const [h, n] of freq) if (n >= minDocs) common.add(h)

  const n = docs.length
  const matrix = Array.from({ length: n }, () => Array(n).fill(null))
  const pairs = []
  for (let i = 0; i < n; i++) {
    matrix[i][i] = 100
    for (let j = i + 1; j < n; j++) {
      const r = comparePair(prepared[i], prepared[j], { common })
      matrix[i][j] = matrix[j][i] = r.similaridade
      const modelShare = r.shinglesModelo / ((r.shinglesComuns + r.shinglesModelo) || 1)
      pairs.push({
        a: docs[i].id, b: docs[j].id, i, j,
        similaridade: r.similaridade, jaccard: r.jaccard, aEmB: r.aEmB, bEmA: r.bEmA,
        nivel: classify(r.similaridade, thresholds),
        trechosCoincidentes: r.trechos.length,
        maiorTrecho: r.trechos[0]?.palavras || 0,
        indicio: interpretPair(r, modelShare, thresholds),
      })
    }
  }
  pairs.sort((p, q) => q.similaridade - p.similaridade)
  return {
    documentos: docs.map((d, i) => ({ id: d.id, nome: d.nome, palavras: prepared[i].words })),
    matriz: matrix,
    pares: pairs,
    limiares: thresholds,
    modelo: { shingles: common.size, minimoDocumentos: docs.length >= 3 ? minDocs : null },
    parametros: { k, ignorarCitacoes: opts.ignorarCitacoes !== false, ignorarModelo: opts.ignorarModelo !== false },
  }
}

function interpretPair(r, modelShare, t) {
  const maior = r.trechos[0]?.palavras || 0
  if (r.similaridade <= t.atencao && maior >= 20) return `Abaixo do limiar, mas há um trecho idêntico de ${maior} palavras: vale conferir.`
  if (r.similaridade <= t.atencao && modelShare > 0.5) return 'Coincidências concentradas no enunciado/modelo comum da turma.'
  if (r.similaridade <= t.atencao) return 'Semelhança dentro do esperado para trabalhos do mesmo tema.'
  const longest = r.trechos[0]?.palavras || 0
  if (longest >= 40) return `Há trechos longos idênticos (o maior com ${longest} palavras): forte indício de cópia entre colegas ou de fonte comum.`
  if (r.trechos.length >= 8) return 'Muitos trechos curtos coincidentes: possível paráfrase de uma mesma fonte ou cópia com pequenas alterações.'
  return 'Sobreposição acima do esperado: vale conferir os trechos lado a lado.'
}

export function pairDetail(docA, docB, opts = {}, allDocs = null) {
  const k = opts.k || 5
  const A = prepare(opts.ignorarCitacoes === false ? docA.texto : stripQuotes(docA.texto), k)
  const B = prepare(opts.ignorarCitacoes === false ? docB.texto : stripQuotes(docB.texto), k)
  let common = new Set()
  if (allDocs && allDocs.length >= 3 && opts.ignorarModelo !== false) {
    const freq = new Map()
    for (const d of allDocs) for (const h of prepare(d.texto, k).sh.keys()) freq.set(h, (freq.get(h) || 0) + 1)
    const minDocs = Math.max(3, Math.ceil(allDocs.length * (opts.limiteModelo ?? 0.5)))
    for (const [h, n] of freq) if (n >= minDocs) common.add(h)
  }
  const r = comparePair(A, B, { common, maxPassages: 200 })
  return { a: { id: docA.id, nome: docA.nome, texto: docA.texto }, b: { id: docB.id, nome: docB.nome, texto: docB.texto }, ...r }
}

/**
 * Compara as frases de um texto com uma lista de fontes (corpus local ou web).
 * Retorna os trechos com maior sobreposição.
 */
export function matchAgainstSources(sentences, sources, { k = 4, minSimilarity = 0.45 } = {}) {
  const prepped = sources.map((s) => ({ ...s, p: prepare(s.texto || '', k) }))
  const hits = []
  for (const sent of sentences) {
    const S = prepare(sent, k)
    if (S.sh.size < 3) continue
    let best = null
    for (const src of prepped) {
      let inter = 0
      for (const h of S.sh.keys()) if (src.p.sh.has(h)) inter++
      const sim = inter / S.sh.size
      if (!best || sim > best.sim) best = { sim, src }
    }
    if (best && best.sim >= minSimilarity) {
      hits.push({ trecho: sent, similaridade: Math.round(best.sim * 100), fonte: { titulo: best.src.titulo, url: best.src.url || null, tipo: best.src.tipo || 'corpus' } })
    }
  }
  return hits
}
