/**
 * Extrator DOCX (processamento 100% local).
 *
 * Lê o pacote OOXML com JSZip e reconstrói, para cada parágrafo, as
 * propriedades efetivas de formatação aplicando a cascata do Word:
 * padrões do documento -> estilo (com herança basedOn) -> formatação direta.
 * Como o DOCX guarda valores declarados (margens, fonte, entrelinha), a
 * verificação é exata, ao contrário do PDF, em que os valores são medidos.
 */
import JSZip from 'jszip'

const TWIPS_PER_CM = 566.929

const attr = (xml, tag, name) => {
  if (!xml) return null
  const re = new RegExp(`<${tag}\\b[^>]*?\\b${name}="([^"]*)"`, 'i')
  const m = xml.match(re)
  return m ? m[1] : null
}
const has = (xml, tag) => !!xml && new RegExp(`<${tag}(\\s|/|>)`).test(xml)
const inner = (xml, tag) => {
  if (!xml) return null
  const m = xml.match(new RegExp(`<${tag}\\b[^>]*?(?:/>|>([\\s\\S]*?)</${tag}>)`))
  return m ? (m[1] ?? '') : null
}
const toggle = (rPr, tag) => {
  if (!has(rPr, tag)) return undefined
  const v = attr(rPr, tag, 'w:val')
  return !(v === '0' || v === 'false' || v === 'none')
}
const decode = (s) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')

function parsePPr(pPr) {
  if (!pPr) return {}
  const out = {}
  const jc = attr(pPr, 'w:jc', 'w:val')
  if (jc) out.align = { both: 'justify', distribute: 'justify', center: 'center', right: 'right', end: 'right', left: 'left', start: 'left' }[jc] || jc
  const line = attr(pPr, 'w:spacing', 'w:line')
  if (line) {
    const rule = attr(pPr, 'w:spacing', 'w:lineRule') || 'auto'
    out.spacing = { line: Number(line), rule }
  }
  const before = attr(pPr, 'w:spacing', 'w:before')
  if (before) out.spaceBefore = Number(before) / 20
  const after = attr(pPr, 'w:spacing', 'w:after')
  if (after) out.spaceAfter = Number(after) / 20
  const fl = attr(pPr, 'w:ind', 'w:firstLine')
  const hang = attr(pPr, 'w:ind', 'w:hanging')
  if (fl != null) out.firstLine = Number(fl) / TWIPS_PER_CM
  if (hang != null) out.firstLine = -Number(hang) / TWIPS_PER_CM
  const left = attr(pPr, 'w:ind', 'w:left') ?? attr(pPr, 'w:ind', 'w:start')
  if (left != null) out.leftIndent = Number(left) / TWIPS_PER_CM
  const ol = attr(pPr, 'w:outlineLvl', 'w:val')
  if (ol != null) out.outlineLevel = Number(ol) + 1
  return out
}

function parseRPr(rPr, theme) {
  if (!rPr) return {}
  const out = {}
  const ascii = attr(rPr, 'w:rFonts', 'w:ascii') || attr(rPr, 'w:rFonts', 'w:hAnsi')
  const asciiTheme = attr(rPr, 'w:rFonts', 'w:asciiTheme') || attr(rPr, 'w:rFonts', 'w:hAnsiTheme')
  if (ascii) out.font = ascii
  else if (asciiTheme) out.font = /major/i.test(asciiTheme) ? theme.major : theme.minor
  const sz = attr(rPr, 'w:sz', 'w:val')
  if (sz) out.sizePt = Number(sz) / 2
  const b = toggle(rPr, 'w:b'); if (b !== undefined) out.bold = b
  const i = toggle(rPr, 'w:i'); if (i !== undefined) out.italic = i
  const u = attr(rPr, 'w:u', 'w:val'); if (u) out.underline = u !== 'none'
  const caps = toggle(rPr, 'w:caps'); if (caps !== undefined) out.caps = caps
  return out
}

function parseStyles(stylesXml, theme) {
  const styles = {}
  let defaultParagraphStyle = null
  const defaults = { p: {}, r: {} }
  if (!stylesXml) return { styles, defaults, defaultParagraphStyle }
  const dd = inner(stylesXml, 'w:docDefaults')
  if (dd) {
    defaults.r = parseRPr(inner(inner(dd, 'w:rPrDefault'), 'w:rPr'), theme)
    defaults.p = parsePPr(inner(inner(dd, 'w:pPrDefault'), 'w:pPr'))
  }
  const re = /<w:style\b([^>]*)>([\s\S]*?)<\/w:style>/g
  let m
  while ((m = re.exec(stylesXml))) {
    const head = m[1]
    const body = m[2]
    const id = (head.match(/w:styleId="([^"]*)"/) || [])[1]
    const type = (head.match(/w:type="([^"]*)"/) || [])[1]
    if (!id) continue
    const s = {
      id, type,
      name: attr(body, 'w:name', 'w:val') || id,
      basedOn: attr(body, 'w:basedOn', 'w:val'),
      p: parsePPr(inner(body, 'w:pPr')),
      r: parseRPr(inner(body, 'w:rPr'), theme),
    }
    styles[id] = s
    if (type === 'paragraph' && /w:default="(1|true)"/.test(head)) defaultParagraphStyle = id
  }
  return { styles, defaults, defaultParagraphStyle }
}

function resolveStyle(styles, id, seen = new Set()) {
  const s = styles[id]
  if (!s || seen.has(id)) return { p: {}, r: {}, name: null }
  seen.add(id)
  const base = s.basedOn ? resolveStyle(styles, s.basedOn, seen) : { p: {}, r: {} }
  return { p: { ...base.p, ...s.p }, r: { ...base.r, ...s.r }, name: s.name }
}

function spacingToRatio(spacing, sizePt) {
  if (!spacing) return 1.0 // padrão do Word sem espaçamento declarado = simples
  if (spacing.rule === 'auto') return spacing.line / 240
  // exato / pelo menos: valor em twips -> pt; razão aproximada em relação à linha simples
  const pt = spacing.line / 20
  return pt / ((sizePt || 12) * 1.15)
}

function readTheme(themeXml) {
  const pick = (block) => {
    const b = inner(themeXml, block)
    return b ? attr(b, 'a:latin', 'typeface') : null
  }
  return { minor: (themeXml && pick('a:minorFont')) || 'Calibri', major: (themeXml && pick('a:majorFont')) || 'Calibri Light' }
}

export const TXBX_RE = /<w:txbxContent\b[^>]*>[\s\S]*?<\/w:txbxContent>/g
export const PARA_RE = /<w:p\b[^>]*?(?:\/>|>([\s\S]*?)<\/w:p>)/g

function paragraphsFromXml(xml) {
  // Retorna os blocos <w:p> de nível superior (ignora o conteúdo de caixas de texto aninhadas).
  // O anotador de DOCX (annotate/docx.js) percorre os parágrafos na MESMA ordem.
  const out = []
  const clean = xml.replace(TXBX_RE, '')
  const re = new RegExp(PARA_RE.source, 'g')
  let m
  while ((m = re.exec(clean))) out.push(m[1] || '')
  return out
}

/**
 * Estima em que página cada parágrafo começa.
 * 1) Se o Word gravou <w:lastRenderedPageBreak/> (arquivos salvos pelo Word), usa essas marcas: é a
 *    paginação real da última vez em que o arquivo foi aberto.
 * 2) Senão, soma quebras de página explícitas e estima pelo volume de texto (linhas por página).
 */
function pageTracker(body, sect) {
  const rendered = /<w:lastRenderedPageBreak\s*\/>/.test(body)
  const pgW = Number(attr(sect, 'w:pgSz', 'w:w') || 11906) / 20
  const pgH = Number(attr(sect, 'w:pgSz', 'w:h') || 16838) / 20
  const m = (k, d) => Number(attr(sect, 'w:pgMar', `w:${k}`) || d) / 20
  const usableH = pgH - m('top', 1701) - m('bottom', 1134)
  const usableW = pgW - m('left', 1701) - m('right', 1134)
  let page = 1
  let used = 0
  const textBefore = (xml, idx) => xml.slice(0, idx).replace(/<w:instrText[\s\S]*?<\/w:instrText>/g, '').replace(/<[^>]+>/g, '').trim()
  return {
    estimated: !rendered,
    place(pXml, pPrXml, info) {
      if (rendered) {
        const marks = [...pXml.matchAll(/<w:lastRenderedPageBreak\s*\/>/g)]
        let start = page
        if (marks.length && !textBefore(pXml, marks[0].index)) start = page + 1
        page += marks.length
        return { page: start, estimated: false }
      }
      if (has(pPrXml, 'w:pageBreakBefore') && used > 0) { page++; used = 0 }
      const br = pXml.search(/<w:br\b[^>]*w:type="page"/)
      if (br >= 0 && !textBefore(pXml, br)) { page++; used = 0 }
      const size = info.sizePt || 12
      const lineH = size * 1.15 * (info.lineSpacing || 1)
      const charW = size * (/times|serif/i.test(info.font || '') ? 0.44 : 0.48)
      const width = Math.max(100, usableW - (info.leftIndentPt || 0))
      const lines = info.chars ? Math.max(1, Math.ceil((info.chars * charW + Math.max(0, info.firstLinePt || 0)) / width)) : 1
      const h = lines * lineH + (info.spaceBefore || 0) + (info.spaceAfter || 0)
      if (used > 0 && used + lineH > usableH) { page++; used = 0 }
      const start = page
      used += h
      while (used > usableH) { page++; used -= usableH }
      if (br >= 0 && textBefore(pXml, br)) { page++; used = 0 }
      if (/<w:sectPr\b/.test(pPrXml || '') && !/w:type\s*w:val="continuous"|<w:type w:val="continuous"/.test(pPrXml)) { page++; used = 0 }
      return { page: start, estimated: true }
    },
  }
}

function runText(runXml) {
  let t = ''
  const re = /<w:(t|tab|br|cr)\b[^>]*?(?:\/>|>([\s\S]*?)<\/w:\1>)/g
  let m
  while ((m = re.exec(runXml))) {
    if (m[1] === 't') t += decode(m[2] || '')
    else if (m[1] === 'tab') t += '\t'
    else t += '\n'
  }
  return t
}

function analyzeHeaderFooter(xml) {
  if (!xml) return null
  const hasPage = /<w:fldSimple[^>]*w:instr="\s*PAGE\b/i.test(xml) || /<w:instrText[^>]*>\s*PAGE\b/i.test(xml)
  if (!hasPage) return null
  // Alinhamento do parágrafo que contém o campo PAGE
  for (const p of paragraphsFromXml(xml)) {
    if (/PAGE\b/.test(p)) {
      const jc = attr(inner(p, 'w:pPr'), 'w:jc', 'w:val')
      const tabRight = /<w:ptab[^>]*w:alignment="right"/.test(p) || /<w:tab\b[^>]*w:val="right"/.test(p)
      if (jc === 'right' || jc === 'end' || tabRight) return 'direita'
      if (jc === 'center') return 'centro'
      return 'esquerda'
    }
  }
  return 'esquerda'
}

export async function extractDocx(data, fileName = 'documento.docx') {
  const zip = await JSZip.loadAsync(data)
  const read = async (p) => (zip.file(p) ? zip.file(p).async('string') : null)
  const docXml = await read('word/document.xml')
  if (!docXml) throw new Error('Arquivo DOCX inválido: word/document.xml não encontrado.')
  const theme = readTheme(await read('word/theme/theme1.xml'))
  const { styles, defaults, defaultParagraphStyle } = parseStyles(await read('word/styles.xml'), theme)
  const normal = defaultParagraphStyle ? resolveStyle(styles, defaultParagraphStyle) : { p: {}, r: {} }

  const body = inner(docXml, 'w:body') || docXml
  const sectFinal = (body.match(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/g) || []).pop() || ''
  const tracker = pageTracker(body, sectFinal)
  const blocks = []
  let pIndex = -1
  for (const pXml of paragraphsFromXml(body)) {
    pIndex++
    const pPrXml = inner(pXml, 'w:pPr')
    const styleId = attr(pPrXml, 'w:pStyle', 'w:val')
    const st = styleId ? resolveStyle(styles, styleId) : normal
    const pBase = { ...defaults.p, ...normal.p, ...st.p, ...parsePPr(pPrXml) }
    const paraRunProps = parseRPr(inner(pPrXml, 'w:rPr'), theme)
    let text = ''
    const runStats = []
    const runRe = /<w:r\b[^>]*>([\s\S]*?)<\/w:r>/g
    let rm
    while ((rm = runRe.exec(pXml))) {
      const rXml = rm[1]
      const t = runText(rXml)
      if (!t) continue
      const rStyleId = attr(inner(rXml, 'w:rPr'), 'w:rStyle', 'w:val')
      const rStyle = rStyleId ? resolveStyle(styles, rStyleId).r : {}
      const r = { ...defaults.r, ...normal.r, ...st.r, ...rStyle, ...parseRPr(inner(rXml, 'w:rPr'), theme) }
      runStats.push({ len: t.trim().length, ...r })
      text += t
    }
    void paraRunProps
    const trimmed = text.replace(/\s+/g, ' ').trim()
    if (!trimmed) {
      tracker.place(pXml, pPrXml, { chars: 0, sizePt: 12, lineSpacing: spacingToRatio(pBase.spacing, 12), spaceAfter: pBase.spaceAfter, spaceBefore: pBase.spaceBefore })
      blocks.push({ text: '', empty: true })
      continue
    }
    // propriedade dominante (por número de caracteres)
    const dominant = (key) => {
      const acc = new Map()
      for (const r of runStats) {
        const v = r[key] ?? (key === 'bold' || key === 'italic' || key === 'underline' || key === 'caps' ? false : null)
        acc.set(v, (acc.get(v) || 0) + r.len)
      }
      let best = null, bestN = -1
      for (const [v, n] of acc) if (n > bestN) { best = v; bestN = n }
      return best
    }
    const sizePt = dominant('sizePt') || 11
    const caps = dominant('caps')
    const lineSpacingRatio = spacingToRatio(pBase.spacing, sizePt)
    const where = tracker.place(pXml, pPrXml, {
      chars: trimmed.length, sizePt, lineSpacing: lineSpacingRatio, font: dominant('font'),
      leftIndentPt: (pBase.leftIndent || 0) * 28.35, firstLinePt: (pBase.firstLine || 0) * 28.35,
      spaceBefore: pBase.spaceBefore, spaceAfter: pBase.spaceAfter,
    })
    blocks.push({
      text: caps ? trimmed.toUpperCase() : trimmed,
      font: dominant('font') || theme.minor,
      sizePt,
      bold: !!dominant('bold'),
      italic: !!dominant('italic'),
      underline: !!dominant('underline'),
      align: pBase.align || 'left',
      lineSpacing: Math.round(spacingToRatio(pBase.spacing, sizePt) * 100) / 100,
      firstLineIndentCm: pBase.firstLine != null ? Math.round(pBase.firstLine * 100) / 100 : 0,
      leftIndentCm: pBase.leftIndent != null ? Math.round(pBase.leftIndent * 100) / 100 : 0,
      styleName: st.name || null,
      outlineLevel: pBase.outlineLevel || headingLevelFromStyle(st.name),
      pageBreakBefore: /<w:br\b[^>]*w:type="page"/.test(pXml) || has(pPrXml, 'w:pageBreakBefore'),
      chars: trimmed.length,
      pIndex,
      page: where.page,
      pageEstimated: where.estimated,
    })
  }

  // Seção final (sectPr do body) define página e margens
  const sect = (body.match(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/g) || []).pop() || ''
  const pgW = Number(attr(sect, 'w:pgSz', 'w:w') || 0)
  const pgH = Number(attr(sect, 'w:pgSz', 'w:h') || 0)
  const mar = (k) => Number(attr(sect, 'w:pgMar', `w:${k}`) || 0) / TWIPS_PER_CM
  const gutter = mar('gutter')
  const margins = sect
    ? {
        superior: round(mar('top')),
        inferior: round(mar('bottom')),
        esquerda: round(mar('left') + gutter),
        direita: round(mar('right')),
        origem: 'declarada',
      }
    : null

  // Paginação: procura o campo PAGE nos cabeçalhos/rodapés
  let pageNumbering = { found: false, position: null, origem: 'declarada', observacao: null }
  const files = Object.keys(zip.files)
  for (const f of files.filter((f) => /^word\/header\d*\.xml$/.test(f))) {
    const pos = analyzeHeaderFooter(await read(f))
    if (pos) { pageNumbering = { found: true, position: `superior-${pos}`, origem: 'declarada' }; break }
  }
  if (!pageNumbering.found) {
    for (const f of files.filter((f) => /^word\/footer\d*\.xml$/.test(f))) {
      const pos = analyzeHeaderFooter(await read(f))
      if (pos) { pageNumbering = { found: true, position: `inferior-${pos}`, origem: 'declarada' }; break }
    }
  }
  const sections = (body.match(/<w:sectPr\b/g) || []).length
  pageNumbering.observacao = sections > 1
    ? `O documento tem ${sections} seções; confira se a numeração aparece só a partir da Introdução.`
    : 'Documento com uma única seção: no Word, a numeração costuma aparecer desde a primeira página.'
  pageNumbering.sections = sections
  pageNumbering.titlePg = /<w:titlePg\b(?![^>]*w:val="(0|false)")/.test(sect)

  const app = await read('docProps/app.xml')
  let pages = app ? Number((app.match(/<Pages>(\d+)<\/Pages>/) || [])[1] || 0) || null : null
  // docProps/app.xml só é atualizado pelo Word ao salvar; se parecer desatualizado, descarta
  const totalChars = blocks.reduce((s, b) => s + (b.chars || 0), 0)
  if (pages != null && pages <= 1 && totalChars > 3500) pages = null
  const lastPage = blocks.reduce((m, b) => Math.max(m, b.page || 0), 0) || null
  if (lastPage && (pages == null || lastPage > pages)) pages = lastPage

  return {
    fileName,
    format: 'docx',
    pageCount: pages,
    page: pgW ? { widthCm: round(pgW / TWIPS_PER_CM), heightCm: round(pgH / TWIPS_PER_CM) } : null,
    margins,
    blocks: blocks.filter((b) => !b.empty).map((b, i) => ({ ...b, index: i })),
    pageNumbering,
    pagesEstimated: tracker.estimated,
    measurementNotes: [
      'DOCX: margens, fonte, espaçamento e recuos lidos diretamente das configurações do arquivo (valores exatos).',
      tracker.estimated
        ? 'DOCX: o arquivo não traz a paginação gravada pelo Word; as páginas indicadas são aproximadas (podem variar ±1).'
        : 'DOCX: páginas indicadas conforme a paginação gravada pelo Word na última vez em que o arquivo foi salvo.',
    ],
  }
}

function headingLevelFromStyle(name) {
  if (!name) return null
  const m = name.match(/^(heading|t[ií]tulo)\s*(\d)/i)
  return m ? Number(m[2]) : null
}

function round(n) {
  return Math.round(n * 100) / 100
}
