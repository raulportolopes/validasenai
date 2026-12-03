/**
 * Extrator PDF (processamento 100% local).
 *
 * O PDF não guarda "margens" ou "entrelinha" como configuração: os valores são
 * MEDIDOS a partir da posição de cada linha de texto na página (pdf.js). Por
 * isso o relatório marca essas medidas como "estimadas" e usa tolerâncias.
 *
 * A biblioteca pdf.js é injetada (`pdfjs`) para que o mesmo código rode no
 * Node (build legacy) e no navegador (build com worker).
 */

const PT_TO_CM = 2.54 / 72

// Fator de altura de linha "simples" de cada família (aprox. ao Word/LibreOffice)
const LINE_FACTOR = { arial: 1.15, calibri: 1.22, 'times new roman': 1.15 }

/** Normaliza nomes internos de fonte (ex.: "ABCDEF+Arial-BoldMT"). */
export function normalizeFontName(raw) {
  if (!raw) return { family: 'Desconhecida', bold: false, italic: false, equivalent: null }
  let n = String(raw).replace(/^[A-Z]{6}\+/, '')
  const bold = /bold|black|heavy|semibold|demi/i.test(n)
  const italic = /italic|oblique/i.test(n)
  n = n.split(/[-,]/)[0].replace(/(PSMT|PS|MT)$/,'').replace(/(Bold|Italic|Regular|Oblique)+$/i, '')
  const map = [
    [/^arial/i, 'Arial'],
    [/^liberationsans|^liberation sans/i, 'Liberation Sans'],
    [/^arimo/i, 'Arimo'],
    [/^helvetica/i, 'Helvetica'],
    [/^calibri/i, 'Calibri'],
    [/^carlito/i, 'Carlito'],
    [/^timesnewroman|^times/i, 'Times New Roman'],
    [/^liberationserif/i, 'Liberation Serif'],
    [/^cambria/i, 'Cambria'],
    [/^verdana/i, 'Verdana'],
    [/^georgia/i, 'Georgia'],
    [/^dejavusans/i, 'DejaVu Sans'],
    [/^segoe/i, 'Segoe UI'],
    [/^courier/i, 'Courier New'],
  ]
  let family = n.replace(/([a-z])([A-Z])/g, '$1 $2')
  for (const [re, name] of map) if (re.test(n)) { family = name; break }
  return { family, bold, italic, equivalent: FONT_EQUIVALENTS[family] || null }
}

/** Fontes metricamente compatíveis (mesmas medidas, nomes diferentes). */
export const FONT_EQUIVALENTS = {
  'Liberation Sans': 'Arial', Arimo: 'Arial', Helvetica: 'Arial',
  Carlito: 'Calibri',
  'Liberation Serif': 'Times New Roman',
}

const median = (arr) => {
  const a = arr.filter((x) => Number.isFinite(x)).sort((x, y) => x - y)
  if (!a.length) return null
  const m = Math.floor(a.length / 2)
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2
}
const pct = (arr, p) => {
  const a = arr.filter((x) => Number.isFinite(x)).sort((x, y) => x - y)
  if (!a.length) return null
  return a[Math.min(a.length - 1, Math.max(0, Math.round((a.length - 1) * p)))]
}
const round = (n, d = 2) => (n == null ? null : Math.round(n * 10 ** d) / 10 ** d)

function buildLines(items, fontInfo) {
  const parts = items
    .filter((it) => it.str && it.str.trim() !== '')
    .map((it) => {
      const [a, b, c, d, e, f] = it.transform
      const size = Math.hypot(c, d) || Math.hypot(a, b)
      const fi = fontInfo[it.fontName] || normalizeFontName(it.fontName)
      return { str: it.str, x: e, y: f, w: it.width, size, font: fi }
    })
    .sort((p, q) => q.y - p.y || p.x - q.x)
  const lines = []
  for (const p of parts) {
    const line = lines.find((l) => Math.abs(l.y - p.y) < Math.max(2, p.size * 0.35))
    if (line) line.parts.push(p)
    else lines.push({ y: p.y, parts: [p] })
  }
  return lines.map((l) => {
    l.parts.sort((p, q) => p.x - q.x)
    let text = ''
    let lastEnd = null
    for (const p of l.parts) {
      if (lastEnd != null && p.x - lastEnd > p.size * 0.18 && !text.endsWith(' ') && !p.str.startsWith(' ')) text += ' '
      text += p.str
      lastEnd = p.x + p.w
    }
    // propriedades dominantes por número de caracteres
    const weight = new Map()
    let size = 0, total = 0, boldChars = 0, italicChars = 0
    for (const p of l.parts) {
      const n = p.str.trim().length
      total += n
      size += p.size * n
      if (p.font.bold) boldChars += n
      if (p.font.italic) italicChars += n
      weight.set(p.font.family, (weight.get(p.font.family) || 0) + n)
    }
    const family = [...weight.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
    return {
      text: text.replace(/\s+/g, ' ').trim(),
      x0: l.parts[0].x,
      x1: Math.max(...l.parts.map((p) => p.x + p.w)),
      y: l.y,
      size: total ? size / total : l.parts[0].size,
      font: family,
      bold: total ? boldChars / total > 0.6 : false,
      italic: total ? italicChars / total > 0.6 : false,
    }
  })
}

export async function extractPdf(data, fileName = 'documento.pdf', pdfjs) {
  if (!pdfjs) throw new Error('pdf.js não foi fornecido ao extrator.')
  const doc = await pdfjs.getDocument({
    data: data instanceof Uint8Array ? data : new Uint8Array(data),
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: false,
  }).promise

  const pages = []
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const vp = page.getViewport({ scale: 1 })
    const tc = await page.getTextContent()
    const fontInfo = {}
    try {
      await page.getOperatorList()
      for (const it of tc.items) {
        if (!it.fontName || fontInfo[it.fontName]) continue
        try {
          const f = page.commonObjs.get(it.fontName)
          fontInfo[it.fontName] = normalizeFontName(f?.name || f?.loadedName)
        } catch { /* fonte ainda não carregada */ }
      }
    } catch { /* segue sem nomes reais de fonte */ }
    pages.push({ number: i, width: vp.width, height: vp.height, lines: buildLines(tc.items, fontInfo) })
    page.cleanup()
  }
  await doc.destroy()

  // Remove cabeçalhos/rodapés repetidos e identifica números de página
  const repeated = new Map()
  for (const pg of pages) for (const l of pg.lines) {
    const key = l.text.replace(/\d+/g, '#')
    if (l.text.length > 3) repeated.set(key, (repeated.get(key) || 0) + 1)
  }
  const numbering = []
  for (const pg of pages) {
    pg.body = []
    for (const l of pg.lines) {
      const inTop = l.y > pg.height * 0.86
      const inBottom = l.y < pg.height * 0.12
      if (/^\d{1,4}$/.test(l.text) && (inTop || inBottom)) {
        const xc = (l.x0 + l.x1) / 2
        const horiz = xc > pg.width * 0.62 ? 'direita' : xc < pg.width * 0.38 ? 'esquerda' : 'centro'
        numbering.push({ page: pg.number, value: Number(l.text), position: `${inTop ? 'superior' : 'inferior'}-${horiz}` })
        continue
      }
      const key = l.text.replace(/\d+/g, '#')
      if ((inTop || inBottom) && pages.length >= 3 && (repeated.get(key) || 0) >= Math.max(3, pages.length * 0.5)) continue
      pg.body.push(l)
    }
  }

  // Tamanho de fonte predominante do corpo (moda ponderada)
  const sizeCount = new Map()
  for (const pg of pages) for (const l of pg.body) {
    const s = Math.round(l.size * 2) / 2
    sizeCount.set(s, (sizeCount.get(s) || 0) + l.text.length)
  }
  const bodySize = [...sizeCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 12

  // Margens: mediana das páginas "cheias" (ignora capa e páginas quase vazias)
  const full = pages.filter((pg) => pg.body.filter((l) => l.text.length > 40).length >= 8)
  const usable = full.length ? full : pages.filter((pg) => pg.body.length)
  const perPage = usable.map((pg) => {
    const longLines = pg.body.filter((l) => l.text.length > 30)
    const ref = longLines.length >= 3 ? longLines : pg.body
    const left = pct(ref.map((l) => l.x0), 0.1)
    const right = pg.width - pct(ref.map((l) => l.x1), 0.9)
    const top = pg.height - Math.max(...pg.body.map((l) => l.y + l.size * 0.75))
    const bottom = Math.min(...pg.body.map((l) => l.y - l.size * 0.22))
    return { left, right, top, bottom, pg }
  })
  // Margens de cada página com texto suficiente (para apontar páginas fora do padrão)
  const pageMargins = pages.filter((pg) => pg.body.filter((l) => l.text.length > 30).length >= 5).map((pg) => {
    const ref = pg.body.filter((l) => l.text.length > 30)
    return {
      page: pg.number,
      esquerda: round(pct(ref.map((l) => l.x0), 0.1) * PT_TO_CM),
      direita: round((pg.width - pct(ref.map((l) => l.x1), 0.9)) * PT_TO_CM),
      superior: round((pg.height - Math.max(...pg.body.map((l) => l.y + l.size * 0.75))) * PT_TO_CM),
    }
  })
  const margins = perPage.length
    ? {
        superior: round(median(perPage.map((p) => p.top)) * PT_TO_CM),
        // a margem inferior só é atingida em páginas completas: usa o menor valor típico
        inferior: (() => { const v = Math.min(...perPage.map((p) => p.bottom)) * PT_TO_CM; return v > 4 ? null : round(v) })(),
        esquerda: round(median(perPage.map((p) => p.left)) * PT_TO_CM),
        direita: round(median(perPage.map((p) => p.right)) * PT_TO_CM),
        origem: 'medida',
      }
    : null

  // Monta blocos (parágrafos) a partir das linhas
  const blocks = []
  for (const pp of perPage.length ? pages : []) {
    const m = perPage.find((p) => p.pg === pp) || perPage[0]
    const leftX = m.left
    const rightX = pp.width - m.right
    const textW = rightX - leftX
    const centerX = (leftX + rightX) / 2
    const lines = pp.body
    const gaps = []
    for (let k = 1; k < lines.length; k++) {
      const g = lines[k - 1].y - lines[k].y
      if (Math.abs(lines[k].size - bodySize) < 0.6 && Math.abs(lines[k - 1].size - bodySize) < 0.6 && g > 0) gaps.push(g)
    }
    const typicalGap = pct(gaps, 0.3) || bodySize * 1.5
    let cur = null
    const flush = () => { if (cur) { blocks.push(finishBlock(cur, { leftX, rightX, textW, centerX })); cur = null } }
    for (let k = 0; k < lines.length; k++) {
      const l = lines[k]
      const prev = lines[k - 1]
      const gap = prev ? prev.y - l.y : Infinity
      const indented = l.x0 - leftX > 0.5 / PT_TO_CM && l.x0 - leftX < 2.2 / PT_TO_CM
      const prevShort = prev && prev.x1 < rightX - 1.2 / PT_TO_CM
      const styleChange = prev && (Math.abs(prev.size - l.size) > 0.6 || prev.bold !== l.bold)
      const centered = (ln) => ln && ln.x0 - leftX > 2.2 / PT_TO_CM && ln.x1 < rightX - 1 / PT_TO_CM
      const startsList = /^([a-z]\)|[-–•]\s|\d+(\.\d+)*\s+[A-ZÀ-Ú])/.test(l.text)
      if (!cur || gap > typicalGap * 1.45 || styleChange || (indented && prevShort) || (prevShort && startsList) || (indented && startsList) || centered(l) !== centered(prev) || (centered(l) && prevShort && Math.abs((l.x0 + l.x1) / 2 - (prev.x0 + prev.x1) / 2) > 0.5 / PT_TO_CM)) {
        flush()
        cur = { page: pp.number, lines: [l], gaps: [] }
      } else {
        cur.lines.push(l)
        cur.gaps.push(gap)
      }
    }
    flush()
  }

  // Continuação de parágrafo que quebrou de página
  const merged = []
  for (const b of blocks) {
    const prev = merged[merged.length - 1]
    if (prev && prev.page === b.page - 1 && prev.continues && !b.startsIndented && !b.bold && b.sizePt === prev.sizePt && /^[a-zà-ú]/.test(b.text)) {
      prev.text += ' ' + b.text
      prev.lineCount += b.lineCount
      prev.lineTexts.push(...b.lineTexts)
      prev.boxes.push(...b.boxes)
      prev.chars = prev.text.length
      continue
    }
    merged.push(b)
  }

  const fontFactor = (fam) => LINE_FACTOR[(FONT_EQUIVALENTS[fam] || fam || '').toLowerCase()] || 1.17
  for (const b of merged) {
    b.lineSpacing = b.rawGap ? round(b.rawGap / b.sizePt / fontFactor(b.font), 2) : null
    delete b.rawGap
  }

  return {
    fileName,
    format: 'pdf',
    pageCount: pages.length,
    page: pages[0] ? { widthCm: round(pages[0].width * PT_TO_CM), heightCm: round(pages[0].height * PT_TO_CM) } : null,
    margins,
    bodySizePt: bodySize,
    pageMargins,
    pageSizePt: pages[0] ? { w: pages[0].width, h: pages[0].height } : null,
    blocks: merged.map((b, i) => ({ ...b, index: i })),
    pageNumbering: summarizeNumbering(numbering, pages.length),
    measurementNotes: [
      'PDF: margens, entrelinha e recuos são estimados a partir da posição do texto nas páginas (tolerância de ±0,3 cm).',
      'Fontes metricamente equivalentes (ex.: Liberation Sans ≈ Arial, Carlito ≈ Calibri) são aceitas, com observação.',
    ],
  }
}

const r1 = (n) => Math.round(n * 10) / 10

function finishBlock(cur, { leftX, rightX, textW, centerX }) {
  const ls = cur.lines
  const first = ls[0]
  const text = ls.map((l) => l.text).join(' ').replace(/(\w)- (\w)/g, '$1$2').replace(/\s+/g, ' ').trim()
  const fam = new Map()
  for (const l of ls) fam.set(l.font, (fam.get(l.font) || 0) + l.text.length)
  const font = [...fam.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
  const sizePt = Math.round(median(ls.map((l) => l.size)) * 2) / 2
  const minX = Math.min(...ls.map((l) => l.x0))
  const maxX = Math.max(...ls.map((l) => l.x1))
  const width = maxX - minX
  const lineCenter = (minX + maxX) / 2
  let align = 'left'
  const fullLines = ls.slice(0, -1).filter((l) => Math.abs(l.x1 - rightX) < 0.35 / PT_TO_CM).length
  if (ls.length >= 2 && fullLines >= (ls.length - 1) * 0.7) align = 'justify'
  else if (Math.abs(lineCenter - centerX) < 0.6 / PT_TO_CM && width < textW * 0.9 && minX - leftX > 0.8 / PT_TO_CM) align = 'center'
  else if (Math.abs(maxX - rightX) < 0.4 / PT_TO_CM && minX - leftX > textW * 0.3) align = 'right'
  const firstIndent = (first.x0 - (ls.length > 1 ? Math.min(...ls.slice(1).map((l) => l.x0)) : leftX)) * PT_TO_CM
  const last = ls[ls.length - 1]
  return {
    text,
    page: cur.page,
    font,
    sizePt,
    bold: ls.filter((l) => l.bold).length > ls.length / 2,
    italic: ls.filter((l) => l.italic).length > ls.length / 2,
    underline: false,
    align,
    rawGap: cur.gaps.length ? median(cur.gaps) : null,
    firstLineIndentCm: round(firstIndent, 2),
    leftIndentCm: round((minX - leftX) * PT_TO_CM, 2),
    lineCount: ls.length,
    lineTexts: ls.map((l) => l.text),
    // retângulo de cada linha (pontos PDF), usado para localizar e anotar o apontamento
    boxes: ls.map((l) => ({ p: cur.page, x0: r1(l.x0), x1: r1(l.x1), y0: r1(l.y - l.size * 0.25), y1: r1(l.y + l.size * 0.85) })),
    startsIndented: first.x0 - leftX > 0.5 / PT_TO_CM,
    continues: Math.abs(last.x1 - rightX) < 0.4 / PT_TO_CM,
    chars: text.length,
  }
}

function summarizeNumbering(nums, pageCount) {
  if (!nums.length) return { found: false, position: null, origem: 'medida', pages: [], observacao: 'Nenhum número de página encontrado no topo ou no rodapé.' }
  const posCount = new Map()
  for (const n of nums) posCount.set(n.position, (posCount.get(n.position) || 0) + 1)
  const position = [...posCount.entries()].sort((a, b) => b[1] - a[1])[0][0]
  const first = nums[0]
  return {
    found: true,
    position,
    origem: 'medida',
    pages: nums,
    firstNumberedPage: first.page,
    firstValue: first.value,
    coverage: round(nums.length / pageCount, 2),
    observacao: `Números encontrados em ${nums.length} de ${pageCount} páginas; o primeiro aparece na página física ${first.page} (valor ${first.value}).`,
  }
}
