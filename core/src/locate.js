/**
 * Localização dos apontamentos no trabalho: página, trecho e (no PDF) o
 * retângulo de cada linha, para marcar o arquivo anotado.
 *
 * Ocorrência:
 *   { pagina, aproximada, trecho, nota?, bloco, paragrafo? (DOCX), caixas? (PDF), modo }
 *   modo: 'trecho' (destaca o texto) · 'paragrafo' (barra na margem) · 'pagina' (nota na página)
 */
import { stripAccents } from './text.js'

const r1 = (n) => Math.round(n * 10) / 10
export const trimEx = (s, n = 160) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 3) + '…' : t }

function keep(ch) {
  const c = ch.charCodeAt(0)
  if ((c >= 97 && c <= 122) || (c >= 48 && c <= 57)) return ch
  if (c >= 65 && c <= 90) return ch.toLowerCase()
  if (c < 128) return ''
  const s = stripAccents(ch).toLowerCase()
  return /^[a-z0-9]$/.test(s) ? s : ''
}

/** Texto reduzido a letras/dígitos minúsculos sem acento (ignora espaços, hifenização e pontuação). */
export function normText(t) {
  let s = ''
  for (let i = 0; i < t.length; i++) s += keep(t[i])
  return s
}

function normLines(lines) {
  let s = ''
  const map = []
  lines.forEach((t, li) => {
    for (let j = 0; j < t.length; j++) {
      const c = keep(t[j])
      if (c) { s += c; map.push({ line: li, pos: j }) }
    }
  })
  return { s, map }
}

/**
 * Retângulos (por linha) do trecho dentro de um bloco do PDF.
 * `offset` = posição exata do trecho em block.text, quando conhecida.
 */
export function boxesFor(block, alvo, offset = null) {
  if (!block?.boxes?.length) return null
  if (!alvo) return block.boxes
  const lines = block.lineTexts && block.lineTexts.length === block.boxes.length ? block.lineTexts : null
  if (!lines) return block.boxes
  const { s, map } = normLines(lines)
  const q = normText(alvo)
  if (!q || !map.length) return block.boxes
  let i = -1
  if (offset != null) i = normText(block.text.slice(0, offset)).length
  if (i < 0 || s.slice(i, i + q.length) !== q) i = s.indexOf(q)
  let len = q.length
  if (i < 0 && q.length > 30) { i = s.indexOf(q.slice(0, 30)); len = Math.min(q.length, s.length - i) }
  if (i < 0) return block.boxes
  const a = map[i]
  const b = map[Math.min(map.length - 1, i + len - 1)]
  const out = []
  for (let li = a.line; li <= b.line; li++) {
    const box = block.boxes[li]
    if (!box) continue
    const n = lines[li].length || 1
    const c0 = li === a.line ? a.pos : 0
    const c1 = li === b.line ? b.pos + 1 : n
    const w = box.x1 - box.x0
    const r = { ...box, x0: r1(box.x0 + w * (c0 / n)), x1: r1(box.x0 + w * Math.max(c1 / n, c0 / n + 0.02)) }
    // linha parcial: guarda o texto da linha para o anotador refinar a posição com a métrica da fonte
    if (c0 > 0 || c1 < n) Object.assign(r, { lt: lines[li], c0, c1, lx0: box.x0, lx1: box.x1 })
    out.push(r)
  }
  return out.length ? out : block.boxes
}

/**
 * Cria o localizador para um documento já segmentado.
 * - block(b, {alvo, trecho, nota, modo, offset})
 * - body(indice, tamanho, opts): posição no seg.bodyText (citações, siglas...)
 * - find(texto, opts): procura o texto em todos os blocos (plágio, IA)
 * - page(n, opts): apontamento de página inteira (margens, paginação)
 */
export function createLocator(doc, seg) {
  const aproximada = doc.format === 'docx' ? doc.pagesEstimated !== false : false
  const semPagina = doc.format === 'txt'
  const starts = []
  let off = 0
  for (const b of seg.bodyBlocks) { starts.push(off); off += b.text.length + 2 }
  const cache = new WeakMap()
  const normOf = (b) => { if (!cache.has(b)) cache.set(b, normText(b.text)); return cache.get(b) }

  const block = (b, o = {}) => {
    if (!b) return null
    const modo = o.modo || 'trecho'
    const occ = {
      pagina: semPagina ? null : b.page ?? null,
      aproximada,
      trecho: trimEx(o.trecho || o.alvo || b.text).replace(/^["“”'‘’]+(?=\S)|(?<=\S)["“”'‘’]+$/g, ''),
      bloco: b.index ?? null,
      modo,
    }
    if (o.nota) occ.nota = o.nota
    if (b.pIndex != null) occ.paragrafo = b.pIndex
    if (b.boxes?.length && b.font) occ.fonte = b.font
    if (b.boxes?.length) {
      const cx = modo === 'trecho' && o.alvo ? boxesFor(b, o.alvo, o.offset) : b.boxes
      occ.caixas = cx
      occ.pagina = cx[0].p
    }
    return occ
  }

  const body = (index, length, o = {}) => {
    let k = 0
    while (k + 1 < starts.length && starts[k + 1] <= index) k++
    const b = seg.bodyBlocks[k]
    if (!b) return null
    const local = index - starts[k]
    const alvo = o.alvo || seg.bodyText.slice(index, index + length)
    return block(b, { ...o, alvo, offset: local })
  }

  const find = (texto, o = {}) => {
    const clean = String(texto || '').replace(/…$/, '')
    const q = normText(clean).slice(0, 80)
    if (q.length < 8) return null
    const b = doc.blocks.find((x) => normOf(x).includes(q))
    if (!b) return null
    return block(b, { alvo: o.modo === 'paragrafo' ? undefined : clean, trecho: o.trecho || clean, ...o })
  }

  const page = (n, o = {}) => (n == null || semPagina ? null : { pagina: n, aproximada, modo: 'pagina', trecho: o.trecho || '', ...(o.nota ? { nota: o.nota } : {}) })

  return { aproximada, semPagina, block, body, find, page }
}

/** Páginas distintas (ordenadas) de uma lista de ocorrências. */
export function pagesOf(ocorrencias = []) {
  return [...new Set(ocorrencias.filter(Boolean).map((o) => o.pagina).filter((p) => p != null))].sort((a, b) => a - b)
}

/** "p. 3–5, 8 e 12" (com "≈" quando a paginação do DOCX é estimada). */
export function formatPaginas(pages = [], aproximada = false, max = 14) {
  if (!pages.length) return ''
  const groups = []
  for (const p of pages) {
    const g = groups[groups.length - 1]
    if (g && p === g[1] + 1) g[1] = p
    else groups.push([p, p])
  }
  const parts = groups.slice(0, max).map(([a, b]) => (a === b ? `${a}` : b === a + 1 ? `${a}, ${b}` : `${a}–${b}`))
  let txt = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}` : parts[0]
  if (groups.length > max) txt = `${parts.join(', ')}…`
  return `p. ${aproximada ? '≈' : ''}${txt}`
}
