/**
 * Utilidades de texto e segmentação estrutural do documento
 * (identifica títulos, resumo, palavras-chave, corpo e referências).
 */

export const stripAccents = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '')

export function words(text) {
  return (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || [])
}

export function splitSentences(text) {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?…])\s+(?=["“(]?[A-ZÀ-Ú0-9])/u)
    .map((s) => s.trim())
    .filter((s) => words(s).length >= 3)
}

const RE = {
  resumo: /^resumo$/i,
  resumoInline: /^resumo\s*[:–—-]\s*(.+)$/i,
  abstract: /^abstract$/i,
  abstractInline: /^abstract\s*[:–—-]\s*(.+)$/i,
  palavrasChave: /^palavras?[\s-]*chave\s*[:.–-]?\s*(.*)$/i,
  keywords: /^key[\s-]*words?\s*[:.–-]?\s*(.*)$/i,
  sumario: /^sum[aá]rio$/i,
  introducao: /^(\d+(\.\d+)*\.?\s*[-–]?\s*)?introdu[cç][aã]o$/i,
  conclusao: /^(\d+(\.\d+)*\.?\s*[-–]?\s*)?(conclus[aã]o|conclus[oõ]es|considera[cç][oõ]es finais|conclus[aã]o e trabalhos futuros)$/i,
  referencias: /^(refer[eê]ncias|refer[eê]ncias bibliogr[aá]ficas|bibliografia)$/i,
  posTextual: /^(ap[eê]ndice|anexo|gloss[aá]rio|[ií]ndice)\b/i,
  semIndicativo: /^(errata|agradecimentos?|lista de .+|resumo|abstract|sum[aá]rio|refer[eê]ncias|gloss[aá]rio|ap[eê]ndice.*|anexo.*|[ií]ndice)$/i,
  numbered: /^(\d+(?:\.\d+){0,6})(\.?)\s*([-–—:]?)\s*(\S.*)$/,
  sumarioEntry: /(\.{4,}|…{2,}|\s\d{1,3}\s*$)/,
  caption: /^(figura|gr[aá]fico|quadro|tabela|imagem|fotografia|esquema|fluxograma|mapa|organograma|desenho|ilustra[cç][aã]o)\s+(\d+)\s*(.?)\s*(.*)$/i,
  fonte: /^fonte\s*:/i,
}
export { RE as PATTERNS }

const isUpper = (s) => {
  const letters = s.replace(/[^\p{L}]/gu, '')
  return letters.length > 0 && letters === letters.toUpperCase()
}
export { isUpper }

/** Classifica um bloco como título (com ou sem indicativo numérico). */
function headingInfo(b) {
  const t = b.text.trim()
  if (t.length > 140 || t.length < 3) return null
  if (RE.sumarioEntry.test(t) && !/^\d+(\.\d+)*$/.test(t)) return null
  if (RE.caption.test(t) || RE.fonte.test(t)) return null
  if (/^[a-z]\)\s/.test(t)) return null
  const endsSentence = /[.;:,]$/.test(t) && !/\.\.\.$/.test(t)
  const m = t.match(RE.numbered)
  if (m && !/^\d{4}\b/.test(t) && !/^\d+[.,]\d+\s*(%|cm|mm|kg|m\b)/.test(t)) {
    const title = m[4]
    const letters = title.replace(/[^\p{L}]/gu, '')
    if (letters.length >= 2 && !endsSentence && /^[\p{L}]/u.test(title) && words(title).length <= 18) {
      const level = m[1].split('.').length
      return { numbered: true, number: m[1], level, separator: (m[2] || '') + (m[3] || ''), title }
    }
  }
  if (endsSentence) return null
  if (RE.semIndicativo.test(t) || RE.introducao.test(t) || RE.conclusao.test(t) || RE.referencias.test(t)) {
    return { numbered: false, level: 1, title: t }
  }
  if (b.outlineLevel && words(t).length <= 18) return { numbered: false, level: b.outlineLevel, title: t }
  return null
}

/**
 * Segmenta o documento em elementos estruturais.
 * @param {{blocks: Array}} doc
 */
export function segment(doc) {
  const blocks = doc.blocks
  const headings = []
  const found = {}
  let sumarioIdx = -1
  let inSumario = false
  const sumarioEntries = []

  blocks.forEach((b, i) => {
    const t = b.text.trim()
    if (RE.sumario.test(t)) { sumarioIdx = i; inSumario = true; found.sumario = { index: i }; return }
    if (inSumario) {
      if (RE.sumarioEntry.test(t) || /^\d+(\.\d+)*\s/.test(t) || RE.semIndicativo.test(t.replace(/\s*\d+$/, ''))) {
        if (RE.sumarioEntry.test(t)) { sumarioEntries.push(t); b.isSumarioEntry = true; return }
      }
      // sai do sumário no primeiro título "real" que não termina com número de página
      if (!RE.sumarioEntry.test(t)) inSumario = false
      else return
    }
    const h = headingInfo(b)
    if (h) { b.heading = h; headings.push({ ...h, index: i, block: b }) }
  })

  const findHeading = (re) => headings.find((h) => re.test(h.block.text.trim()))
  const intro = findHeading(RE.introducao)
  const concl = [...headings].reverse().find((h) => RE.conclusao.test(h.block.text.trim()))
  const refs = [...headings].reverse().find((h) => RE.referencias.test(h.block.text.trim()))
  if (intro) found.introducao = { index: intro.index }
  if (concl) found.conclusao = { index: concl.index }
  if (refs) found.referencias = { index: refs.index }

  // Resumo / Abstract (título isolado ou "Resumo: ..." inline)
  const takeAbstract = (reTitle, reInline, reKw) => {
    for (let i = 0; i < blocks.length; i++) {
      const t = blocks[i].text.trim()
      if (reTitle.test(t)) {
        const parts = []
        let kw = null
        for (let j = i + 1; j < blocks.length && j < i + 25; j++) {
          const tj = blocks[j].text.trim()
          if (reKw.test(tj)) { kw = { index: j, text: tj, block: blocks[j] }; break }
          if (blocks[j].heading) break
          parts.push(blocks[j])
        }
        return { index: i, paragraphs: parts, text: parts.map((p) => p.text).join(' '), keywords: kw }
      }
      const inl = t.match(reInline)
      if (inl) {
        let kw = null
        const parts = [{ ...blocks[i], text: inl[1] }]
        for (let j = i + 1; j < blocks.length && j < i + 8; j++) {
          const tj = blocks[j].text.trim()
          if (reKw.test(tj)) { kw = { index: j, text: tj, block: blocks[j] }; break }
          if (blocks[j].heading) break
          parts.push(blocks[j])
        }
        return { index: i, inline: true, paragraphs: parts, text: parts.map((p) => p.text).join(' '), keywords: kw }
      }
    }
    return null
  }
  const resumo = takeAbstract(RE.resumo, RE.resumoInline, RE.palavrasChave)
  const abstract = takeAbstract(RE.abstract, RE.abstractInline, RE.keywords)
  if (resumo) { found.resumo = resumo; if (resumo.keywords) found.palavrasChave = resumo.keywords }
  if (abstract) { found.abstract = abstract; if (abstract.keywords) found.keywords = abstract.keywords }
  if (!found.palavrasChave) {
    const i = blocks.findIndex((b) => RE.palavrasChave.test(b.text.trim()))
    if (i >= 0) found.palavrasChave = { index: i, text: blocks[i].text.trim(), block: blocks[i] }
  }
  if (!found.keywords) {
    const i = blocks.findIndex((b) => RE.keywords.test(b.text.trim()))
    if (i >= 0) found.keywords = { index: i, text: blocks[i].text.trim(), block: blocks[i] }
  }

  // Pré-textuais: capa, folha de rosto, folha de aprovação
  const firstTextual = intro ? intro.index : Math.min(...[resumo?.index, sumarioIdx].filter((x) => x >= 0), blocks.length)
  const pre = blocks.slice(0, Math.max(0, firstTextual))
  const coverZone = doc.format === 'pdf' ? pre.filter((b) => b.page === 1) : pre.slice(0, 14)
  const coverText = coverZone.map((b) => b.text).join(' ')
  if (coverZone.length >= 3 && /(senai|faculdade|escola|universidade|centro|instituto|col[eé]gio)/i.test(coverText) && /\b(19|20)\d{2}\b/.test(coverText)) {
    found.capa = { index: 0 }
  }
  const rosto = pre.findIndex((b) => /(trabalho de conclus[aã]o|apresentad[oa]\s+(à|ao|a|como|para)|requisito (parcial )?(para|à)|obten[cç][aã]o do (t[ií]tulo|grau)|orientador|orientadora)/i.test(b.text))
  if (rosto >= 0) found.folhaRosto = { index: rosto }
  const aprov = pre.findIndex((b) => /(banca examinadora|aprovad[oa] em|folha de aprova)/i.test(b.text))
  if (aprov >= 0) found.folhaAprovacao = { index: aprov }

  // Corpo textual: da introdução até as referências
  const start = intro ? intro.index : Math.max(abstract?.keywords?.index ?? -1, resumo?.keywords?.index ?? -1, sumarioIdx) + 1
  const endCandidates = [refs?.index, headings.find((h) => h.index > start && RE.posTextual.test(h.block.text.trim()))?.index].filter((x) => x != null)
  const end = endCandidates.length ? Math.min(...endCandidates) : blocks.length
  const bodyBlocks = blocks.slice(start, end).filter((b) => !b.heading && !b.isSumarioEntry)
  const sectionHeadings = headings.filter((h) => h.index >= start && h.index < end)
  const middle = sectionHeadings.filter((h) => (!intro || h.index > intro.index) && (!concl || h.index < concl.index) && h !== intro && h !== concl)
  if (middle.length || (intro && concl && bodyBlocks.length > 6)) found.desenvolvimento = { count: middle.length }

  // Referências
  let references = []
  if (refs) {
    for (let i = refs.index + 1; i < blocks.length; i++) {
      const b = blocks[i]
      if (b.heading && RE.posTextual.test(b.text.trim())) break
      if (b.heading && headingInfo(b)?.numbered === false && !/^[A-ZÀ-Ú]+,/.test(b.text)) break
      references.push(...splitReferenceBlock(b))
    }
  }

  return {
    headings,
    found,
    intro, concl, refsHeading: refs,
    resumo, abstract,
    sumarioEntries,
    bodyBlocks,
    bodyText: bodyBlocks.map((b) => b.text).join('\n\n'),
    references,
  }
}

const REF_START = /^([A-ZÀ-Ú]{2,}[A-ZÀ-Ú'\s-]*[,.]|https?:\/\/|www\.|[A-ZÀ-Ú][a-zà-ú]+,\s[A-ZÀ-Ú])/
/** No PDF, referências sem linha em branco entre si chegam unidas num só bloco. */
function splitReferenceBlock(b) {
  if (!b.lineTexts || b.lineTexts.length < 2) return [b]
  const groups = []
  b.lineTexts.forEach((line, i) => {
    const prev = groups[groups.length - 1]
    if (prev && !(REF_START.test(line) && /[./]$/.test(prev.lines[prev.lines.length - 1]))) prev.idx.push(i), prev.lines.push(line)
    else groups.push({ lines: [line], idx: [i] })
  })
  if (groups.length === 1) return [b]
  return groups.map(({ lines: g, idx }) => {
    const boxes = b.boxes ? idx.map((i) => b.boxes[i]).filter(Boolean) : undefined
    return { ...b, text: g.join(' ').replace(/(\w)- (\w)/g, '$1$2').replace(/\s+/g, ' ').trim(), lineTexts: g, lineCount: g.length, chars: g.join(' ').length, splitFromBlock: true, boxes, page: boxes?.[0]?.p ?? b.page }
  })
}
