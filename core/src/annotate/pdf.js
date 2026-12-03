/**
 * PDF anotado: devolve o próprio trabalho do aluno com
 *  - trechos destacados (anotações de realce, com comentário ao passar o mouse
 *    no Acrobat, Edge e Firefox; visíveis e imprimíveis em qualquer leitor);
 *  - barras na margem para problemas do parágrafo inteiro (formatação, IA);
 *  - números na margem, iguais aos do relatório;
 *  - notas no topo da página para problemas da página (margens, paginação);
 *  - páginas de resumo no final, com a explicação de cada número.
 *
 * Também gera só o relatório em PDF (reportPdf), útil para trabalhos em DOCX.
 * Roda no navegador e no Node (pdf-lib).
 */
import {
  PDFDocument, StandardFonts, rgb, PDFHexString, PDFString,
  pushGraphicsState, popGraphicsState, setGraphicsState, setFillingRgbColor, rectangle, fill,
} from 'pdf-lib'
import { formatPaginas } from '../locate.js'
import { stripAccents } from '../text.js'

export const CORES = {
  nao_conforme: { tag: [0.7, 0.18, 0.18], hl: [1, 0.5, 0.5], rotulo: 'Não conforme' },
  parcial: { tag: [0.62, 0.42, 0.05], hl: [1, 0.86, 0.2], rotulo: 'Parcialmente conforme' },
  plagio: { tag: [0.76, 0.34, 0.03], hl: [1, 0.66, 0.3], rotulo: 'Semelhança com fonte' },
  ia: { tag: [0.42, 0.28, 0.72], hl: [0.78, 0.68, 1], rotulo: 'Indicador de IA (apoio)' },
}
const NAVY = rgb(0.06, 0.16, 0.33)
const GREY = rgb(0.35, 0.38, 0.43)
const STATUS_TXT = { nao_conforme: 'Não conforme', parcial: 'Parcialmente conforme', plagio: 'Semelhança com fonte', ia: 'Indicador de IA — apoio à decisão, não é prova' }

/** Seleciona os apontamentos conforme as opções do professor. */
export function selecionar(rel, opts = {}) {
  const inc = { conformidade: true, plagio: true, ia: true, ...(opts.incluir || {}) }
  return (rel.apontamentos || []).filter((a) => inc[a.tipo] !== false)
}

const REPL = { '≈': '~', '→': '->', '←': '<-', '≥': '>=', '≤': '<=', '✓': 'OK', '✗': 'X', ' ': ' ', '\t': ' ', '′': "'", '″': '"', '−': '-', '‑': '-', ' ': ' ', '​': '', '\r': '' }
function makeSafe(font) {
  const set = new Set(font.getCharacterSet())
  return (s) => {
    let out = ''
    for (const ch of String(s ?? '')) {
      if (ch === '\n') { out += ch; continue }
      if (REPL[ch] != null) { out += REPL[ch]; continue }
      if (set.has(ch.codePointAt(0))) { out += ch; continue }
      const base = stripAccents(ch)
      out += base.length === 1 && set.has(base.codePointAt(0)) ? base : '?'
    }
    return out
  }
}

function wrap(text, font, size, maxW) {
  const lines = []
  for (const para of String(text).split('\n')) {
    let cur = ''
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const tryLine = cur ? `${cur} ${word}` : word
      if (font.widthOfTextAtSize(tryLine, size) <= maxW) { cur = tryLine; continue }
      if (cur) lines.push(cur)
      let w = word
      while (font.widthOfTextAtSize(w, size) > maxW) {
        let k = w.length - 1
        while (k > 1 && font.widthOfTextAtSize(w.slice(0, k), size) > maxW) k--
        lines.push(w.slice(0, k))
        w = w.slice(k)
      }
      cur = w
    }
    lines.push(cur)
  }
  return lines
}

function fitOne(text, font, size, maxW) {
  if (font.widthOfTextAtSize(text, size) <= maxW) return text
  let t = text
  while (t.length > 3 && font.widthOfTextAtSize(t + '…', size) > maxW) t = t.slice(0, -1)
  return t + '…'
}

const rgbOf = (a) => rgb(a[0], a[1], a[2])

const ONDE = (a, aprox) => a.abrangencia === 'documento' ? 'documento inteiro'
  : a.abrangencia === 'ausente' ? 'elemento não encontrado no trabalho'
  : a.abrangencia === 'geral' ? `quase todo o texto (${formatPaginas(a.paginas, aprox)})`
  : formatPaginas(a.paginas, aprox)

/**
 * Refina o início/fim do destaque numa linha usando a métrica da fonte
 * (Times para serifadas, Helvetica para Arial/Calibri e similares), inclusive
 * em linhas justificadas (espaço extra distribuído entre as palavras).
 */
function refineX(c, fam, metrics, safe) {
  if (!c.lt) return c
  const f = /serif|times|georgia|cambria|garamond|book/i.test(fam || '') && !/sans/i.test(fam || '') ? metrics.times : metrics.helv
  const size = Math.max(4, (c.y1 - c.y0) / 1.1)
  const t = safe(c.lt)
  if (t.length !== c.lt.length) return c
  const W = c.lx1 - c.lx0
  const nat = f.widthOfTextAtSize(t, size)
  const spaces = (t.match(/ /g) || []).length
  const pos = (k) => {
    const pre = t.slice(0, k)
    const w = f.widthOfTextAtSize(pre, size)
    if (W > nat && spaces) return c.lx0 + w + ((W - nat) / spaces) * (pre.match(/ /g) || []).length
    return c.lx0 + (nat ? (w / nat) * W : 0)
  }
  return { ...c, x0: pos(c.c0), x1: Math.max(pos(c.c1), pos(c.c0) + 2) }
}

function drawTag(page, x, y, n, cor, bold) {
  const t = String(n)
  const fs = t.length >= 3 ? 5.2 : 6.4
  const w = bold.widthOfTextAtSize(t, fs)
  const r = Math.max(6, w / 2 + 2.4)
  page.drawEllipse({ x, y, xScale: r, yScale: 6, color: rgbOf(cor.tag), borderColor: rgb(1, 1, 1), borderWidth: 0.8 })
  page.drawText(t, { x: x - w / 2, y: y - fs * 0.36, size: fs, font: bold, color: rgb(1, 1, 1) })
  return r
}

/** Anotação de realce (Highlight) com aparência própria, para aparecer em todos os leitores. */
function addHighlight(pdf, page, rects, cor, contents, opacity = 0.45) {
  const ctx = pdf.context
  const x0 = Math.min(...rects.map((r) => r.x0)), y0 = Math.min(...rects.map((r) => r.y0))
  const x1 = Math.max(...rects.map((r) => r.x1)), y1 = Math.max(...rects.map((r) => r.y1))
  const gs = ctx.obj({ Type: 'ExtGState', BM: 'Multiply', ca: opacity, CA: opacity })
  const ops = [pushGraphicsState(), setGraphicsState('GS0'), setFillingRgbColor(...cor), ...rects.map((r) => rectangle(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0)), fill(), popGraphicsState()]
  const ap = ctx.register(ctx.formXObject(ops, { BBox: [x0, y0, x1, y1], Resources: { ExtGState: { GS0: gs } } }))
  const annot = ctx.obj({
    Type: 'Annot', Subtype: 'Highlight', Rect: [x0, y0, x1, y1],
    QuadPoints: rects.flatMap((r) => [r.x0, r.y1, r.x1, r.y1, r.x0, r.y0, r.x1, r.y0]),
    C: cor, CA: opacity, F: 4,
    T: PDFHexString.fromText('ValidaSENAI'),
    Contents: PDFHexString.fromText(contents),
    M: PDFString.fromDate(new Date()),
    AP: { N: ap },
  })
  page.node.addAnnot(ctx.register(annot))
}

function comentario(a, o, aprox) {
  const L = [`[${a.n}] ${a.titulo} — ${STATUS_TXT[a.status] || a.status}`]
  if (o?.nota) L.push(`Neste ponto: ${o.nota}`)
  if (a.encontrado) L.push(`Encontrado: ${a.encontrado}`)
  if (a.esperado) L.push(`Esperado: ${a.esperado}`)
  if (a.comoCorrigir) L.push(`Como corrigir: ${a.comoCorrigir}`)
  const onde = formatPaginas(a.paginas, aprox)
  if (onde) L.push(`Onde: ${onde}`)
  if (a.referencia) L.push(`Referência: ${a.referencia}`)
  return L.join('\n')
}

/**
 * @param {Uint8Array|ArrayBuffer} bytes PDF original do aluno
 * @param {object} rel relatório de analyzeDocument
 * @param {{incluir?: {conformidade?: boolean, plagio?: boolean, ia?: boolean}}} opts
 * @returns {Promise<Uint8Array>}
 */
export async function annotatePdf(bytes, rel, opts = {}) {
  const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false })
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const safe = makeSafe(font)
  const metrics = { helv: font, times: await pdf.embedFont(StandardFonts.TimesRoman) }
  const pages = pdf.getPages()
  const itens = selecionar(rel, opts)
  const aprox = !!rel.documento?.paginasAproximadas

  const state = pages.map(() => ({ rightTags: [], leftTags: [], bars: [], notes: [] }))
  const st = (p) => state[p - 1]
  const tagAt = (pg, side, y, n, cor) => {
    const s = st(pg)
    const { width } = pages[pg - 1].getCropBox()
    const list = side === 'right' ? s.rightTags : s.leftTags
    if (list.some((t) => t.n === n && Math.abs(t.y - y) < 16)) return
    for (let tries = 0; tries < 30; tries++) {
      for (let slot = 0; slot < 4; slot++) {
        const x = side === 'right' ? width - 46 + slot * 12 : null
        const xl = side === 'left' ? s.leftBase - 10 - slot * 13 : x
        if (!list.some((t) => t.slot === slot && Math.abs(t.y - y) < 12.5)) {
          list.push({ n, y, slot, x: xl, cor })
          return
        }
      }
      y -= 12
    }
  }

  for (const a of itens) {
    const cor = CORES[a.cor] || CORES.parcial
    if (a.abrangencia !== 'pontual') {
      const first = a.ocorrencias.find((o) => o.pagina != null)?.pagina || 1
      const txt = a.abrangencia === 'ausente'
        ? `${a.titulo}: não encontrado no trabalho.`
        : `${a.titulo}: ${a.encontrado || ''} — vale para ${ONDE(a, aprox)}. Esperado: ${a.esperado || ''}`
      if (st(first)) st(first).notes.push({ n: a.n, cor, txt, geral: true })
      continue
    }
    for (const o of a.ocorrencias) {
      if (o.caixas?.length) {
        const byPage = new Map()
        for (const c of o.caixas) { if (!byPage.has(c.p)) byPage.set(c.p, []); byPage.get(c.p).push(c) }
        for (const [pg, cx] of byPage) {
          if (!pages[pg - 1]) continue
          const page = pages[pg - 1]
          const txt = comentario(a, o, aprox)
          if (o.modo === 'paragrafo') {
            const s = st(pg)
            const minX = Math.min(...cx.map((c) => c.x0))
            const y0 = Math.min(...cx.map((c) => c.y0)), y1 = Math.max(...cx.map((c) => c.y1))
            let k = 0
            while (s.bars.some((b) => b.k === k && b.y0 < y1 && b.y1 > y0)) k++
            const x = minX - 8 - k * 4
            s.bars.push({ k, y0, y1 })
            s.leftBase = Math.min(s.leftBase ?? Infinity, minX - 8 - 4 * 3)
            addHighlight(pdf, page, [{ x0: x, x1: x + 2.6, y0, y1 }], cor.tag, txt, 0.9)
            s.pendingLeft = s.pendingLeft || []
            s.pendingLeft.push({ n: a.n, y: y1 - 5, cor })
          } else {
            const rects = cx.map((c) => refineX(c, o.fonte, metrics, safe)).map((c) => ({ x0: c.x0 - 0.8, x1: c.x1 + 0.8, y0: c.y0, y1: c.y1 }))
            addHighlight(pdf, page, rects, cor.hl, txt, 0.45)
            tagAt(pg, 'right', (rects[0].y0 + rects[0].y1) / 2, a.n, cor)
          }
        }
      } else if (o.pagina != null && st(o.pagina)) {
        st(o.pagina).notes.push({ n: a.n, cor, txt: `${a.titulo}: ${o.nota || a.encontrado || ''}` })
      }
    }
  }

  // Desenha números, barras laterais e notas de página
  pages.forEach((page, i) => {
    const s = state[i]
    const { x: bx, y: by, width, height } = page.getCropBox()
    for (const p of s.pendingLeft || []) tagAt(i + 1, 'left', p.y, p.n, p.cor)
    for (const t of s.rightTags) drawTag(page, bx + t.x, t.y, t.n, t.cor, bold)
    for (const t of s.leftTags) drawTag(page, t.x, t.y, t.n, t.cor, bold)
    if (s.notes.length) {
      const seen = new Set()
      const notes = s.notes
        .filter((nt) => { const k = `${nt.n}|${nt.txt}`; if (seen.has(k)) return false; seen.add(k); return true })
        .sort((p, q) => (p.geral ? 1 : 0) - (q.geral ? 1 : 0) || p.n - q.n)
      // no máximo 3 linhas, para caber em qualquer margem superior (>= 2 cm)
      const shown = notes.length > 3 ? notes.slice(0, 2) : notes
      let y = by + height - 11
      const line = (nt, txt0) => {
        const txt = fitOne(safe(txt0), font, 6.8, width - 150)
        const w = font.widthOfTextAtSize(txt, 6.8)
        page.drawRectangle({ x: bx + 14, y: y - 4.3, width: w + 26, height: 10.4, color: rgb(1, 0.99, 0.9), borderColor: rgbOf(nt.cor.tag), borderWidth: 0.5, opacity: 0.95 })
        drawTag(page, bx + 22, y + 0.9, nt.n, nt.cor, bold)
        page.drawText(txt, { x: bx + 32, y: y - 1.4, size: 6.8, font, color: rgb(0.1, 0.1, 0.1) })
        y -= 11.5
      }
      shown.forEach((nt) => line(nt, nt.txt))
      if (notes.length > shown.length) {
        const rest = notes.slice(shown.length)
        line({ n: '+', cor: { tag: [0.35, 0.38, 0.43] } }, `Também nesta página: ${rest.map((r) => `[${r.n}] ${r.txt.split(':')[0]}`).join('; ')} — detalhes no resumo no final do arquivo.`)
      }
    }
  })

  // Aviso na primeira página
  if (pages[0]) {
    const { x: bx, y: by, width } = pages[0].getCropBox()
    const msg = safe(`Anotado pelo ValidaSENAI: ${itens.length} apontamento(s) numerado(s). Legenda e explicação de cada número nas últimas páginas.`)
    const t = fitOne(msg, font, 7, width - 40)
    pages[0].drawRectangle({ x: bx + 14, y: by + 8, width: font.widthOfTextAtSize(t, 7) + 12, height: 12, color: rgb(0.93, 0.95, 0.99), borderColor: NAVY, borderWidth: 0.5 })
    pages[0].drawText(t, { x: bx + 20, y: by + 11.5, size: 7, font, color: NAVY })
  }

  await drawSummary(pdf, rel, itens, { font, bold, safe, anexado: true })
  return pdf.save()
}

/** Só o relatório de apontamentos em PDF (para DOCX ou para arquivar). */
export async function reportPdf(rel, opts = {}) {
  const pdf = await PDFDocument.create()
  pdf.setTitle(`ValidaSENAI — ${rel.documento?.arquivo || 'relatório'}`)
  pdf.setProducer('ValidaSENAI')
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  await drawSummary(pdf, rel, selecionar(rel, opts), { font, bold, safe: makeSafe(font), anexado: false })
  return pdf.save()
}

const fmtData = (iso) => {
  const d = iso ? new Date(iso) : new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`
}

async function drawSummary(pdf, rel, itens, { font, bold, safe, anexado }) {
  const W = 595.28, H = 841.89, M = 48
  const aprox = !!rel.documento?.paginasAproximadas
  const created = []
  let page, y
  const newPage = () => { page = pdf.addPage([W, H]); created.push(page); y = H - M }
  const need = (h) => { if (y - h < M + 14) newPage() }
  const text = (t, { size = 9, f = font, color = rgb(0.12, 0.12, 0.14), x = M, maxW = W - 2 * M, gap = 1.35 } = {}) => {
    for (const line of wrap(safe(t), f, size, maxW)) {
      need(size * gap)
      page.drawText(line, { x, y: y - size, size, font: f, color })
      y -= size * gap
    }
  }
  newPage()
  page.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: NAVY })
  text(anexado ? 'Relatório de apontamentos (anexado ao trabalho)' : 'Relatório de apontamentos', { size: 16, f: bold, color: NAVY })
  y -= 2
  text(`ValidaSENAI · ABNT + Manual de normalização SENAI-SP · ${fmtData(rel.geradoEm)}`, { size: 8.5, color: GREY })
  y -= 6
  text(`Arquivo: ${rel.documento?.arquivo || '—'}   ·   Tipo de trabalho: ${rel.perfil?.nome || '—'}   ·   Páginas: ${rel.documento?.paginas ?? '—'}`, { size: 9 })
  const ia = rel.ia
  text(`Conformidade: ${rel.conformidade?.pontuacao ?? '—'}/100   ·   Semelhança com fontes: ${rel.plagio?.percentual ?? '—'}%   ·   Indicador de IA: ${ia?.indicador == null ? 'inconclusivo' : `${ia.indicador}/100 (${ia.faixa})`}`, { size: 9, f: bold })
  y -= 4
  text(rel.documento?.notaPaginas || '', { size: 8, color: GREY })
  y -= 8

  // Legenda
  text('Como ler as marcações', { size: 10.5, f: bold, color: NAVY })
  y -= 2
  const leg = [['nao_conforme', 'Não conforme'], ['parcial', 'Parcialmente conforme'], ['plagio', 'Semelhança com fonte'], ['ia', 'Indicador de IA (apoio)']]
  need(16)
  let lx = M
  for (const [k, label] of leg) {
    const c = CORES[k]
    page.drawRectangle({ x: lx, y: y - 10, width: 18, height: 9, color: rgbOf(c.hl), opacity: 0.7, borderColor: rgbOf(c.tag), borderWidth: 0.6 })
    page.drawText(safe(label), { x: lx + 22, y: y - 8.5, size: 8, font })
    lx += 26 + font.widthOfTextAtSize(safe(label), 8) + 14
  }
  y -= 16
  text(anexado
    ? 'Trecho destacado = local exato do apontamento. Barra colorida na margem esquerda = vale para o parágrafo inteiro. Número no círculo = item desta lista. Nota no topo da página = vale para a página ou para o texto todo. No Adobe Reader, Edge ou Firefox, passe o mouse sobre o destaque para ler o comentário.'
    : 'Cada número corresponde a um apontamento; as páginas indicam onde ele ocorre no trabalho.', { size: 8, color: GREY })
  y -= 8

  // Índice por página
  const porPagina = new Map()
  for (const a of itens) for (const p of a.paginas || []) { if (!porPagina.has(p)) porPagina.set(p, new Set()); porPagina.get(p).add(a.n) }
  if (porPagina.size) {
    text('Apontamentos por página', { size: 10.5, f: bold, color: NAVY })
    y -= 2
    for (const [p, ns] of [...porPagina.entries()].sort((a, b) => a[0] - b[0])) text(`Página ${aprox ? '≈' : ''}${p}: ${[...ns].sort((a, b) => a - b).map((n) => `[${n}]`).join(' ')}`, { size: 8.5 })
    const gerais = itens.filter((a) => a.abrangencia === 'documento').map((a) => `[${a.n}]`)
    if (gerais.length) text(`Documento inteiro: ${gerais.join(' ')}`, { size: 8.5 })
    const ausentes = itens.filter((a) => a.abrangencia === 'ausente').map((a) => `[${a.n}]`)
    if (ausentes.length) text(`Elementos não encontrados: ${ausentes.join(' ')}`, { size: 8.5 })
    y -= 8
  }

  // Lista detalhada
  text(itens.length ? `Apontamentos (${itens.length})` : 'Nenhum apontamento: o trabalho atende aos critérios verificados.', { size: 10.5, f: bold, color: NAVY })
  y -= 4
  for (const a of itens) {
    const cor = CORES[a.cor] || CORES.parcial
    need(40)
    drawTag(page, M + 6, y - 6, a.n, cor, bold)
    const head = wrap(safe(`${a.titulo} — ${STATUS_TXT[a.status] || a.status}`), bold, 9.5, W - 2 * M - 18)
    head.forEach((line, i) => { page.drawText(line, { x: M + 16, y: y - 9.5 - i * 12, size: 9.5, font: bold, color: rgbOf(cor.tag) }) })
    y -= 12 * head.length + 2
    const ind = { x: M + 16, maxW: W - 2 * M - 16, size: 8.5 }
    const onde = ONDE(a, aprox)
    if (onde) text(`Onde: ${onde}`, { ...ind, f: bold })
    if (a.encontrado) text(`Encontrado: ${a.encontrado}${a.detalhe ? ` — ${a.detalhe}` : ''}`, ind)
    if (a.esperado) text(`Esperado: ${a.esperado}`, ind)
    if (a.comoCorrigir) text(`Como corrigir: ${a.comoCorrigir}`, ind)
    const occ = a.ocorrencias.filter((o) => o.trecho || o.nota)
    const max = a.abrangencia === 'geral' ? 3 : 8
    for (const o of occ.slice(0, max)) {
      const pg = o.pagina != null ? `p. ${o.aproximada ? '≈' : ''}${o.pagina} — ` : ''
      text(`• ${pg}${o.trecho ? `“${o.trecho}”` : ''}${o.nota ? `${o.trecho ? ' — ' : ''}${o.nota}` : ''}`, { ...ind, x: M + 22, maxW: W - 2 * M - 22, size: 8, color: rgb(0.25, 0.27, 0.3) })
    }
    if (occ.length > max) text(`… e mais ${occ.length - max} ocorrência(s).`, { ...ind, x: M + 22, size: 8, color: GREY })
    if (a.referencia) text(`Referência: ${a.referencia}${a.url ? ` (${a.url})` : ''}`, { ...ind, size: 7.5, color: GREY })
    y -= 8
  }
  if (rel.ia) {
    y -= 4
    text(`Sobre o indicador de IA: ${rel.ia.aviso || 'apoio à decisão, não é prova.'}`, { size: 7.5, color: GREY })
  }
  created.forEach((pg, i) => {
    pg.drawText(safe(`ValidaSENAI · relatório de apontamentos · página ${i + 1} de ${created.length}`), { x: M, y: 24, size: 7, font, color: GREY })
  })
}
