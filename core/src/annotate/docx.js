/**
 * DOCX anotado: devolve o próprio arquivo do aluno com COMENTÁRIOS do Word
 * (painel de comentários na margem) nos parágrafos apontados. Nada do texto do
 * aluno é alterado: só são acrescentadas as marcas de comentário.
 *
 * Os parágrafos são localizados pelo índice `paragrafo` (pIndex) gerado pelo
 * extrator, percorrendo o document.xml na MESMA ordem (caixas de texto são
 * mascaradas, como no extrator).
 */
import JSZip from 'jszip'
import { TXBX_RE, PARA_RE } from '../extract/docx.js'
import { formatPaginas } from '../locate.js'

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
// remove caracteres inválidos em XML 1.0
const clean = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')

const STATUS_TXT = { nao_conforme: 'Não conforme', parcial: 'Parcialmente conforme', plagio: 'Semelhança com fonte', ia: 'Indicador de IA (apoio à decisão, não é prova)' }
const MAX_POR_ITEM = 25

function commentXml(id, paragraphs, date) {
  const ps = paragraphs.filter(Boolean).map((t, i) =>
    `<w:p><w:pPr><w:pStyle w:val="CommentText"/></w:pPr>${i === 0 ? '<w:r><w:rPr><w:rStyle w:val="CommentReference"/></w:rPr><w:annotationRef/></w:r>' : ''}<w:r>${i === 0 ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${esc(clean(t))}</w:t></w:r></w:p>`).join('')
  return `<w:comment w:id="${id}" w:author="ValidaSENAI" w:date="${date}" w:initials="VS">${ps}</w:comment>`
}

/**
 * @param {Uint8Array|ArrayBuffer} bytes DOCX original
 * @param {object} rel relatório de analyzeDocument (com `apontamentos`)
 * @param {{incluir?: object}} opts
 * @returns {Promise<Uint8Array>}
 */
export async function annotateDocx(bytes, rel, opts = {}) {
  const inc = { conformidade: true, plagio: true, ia: true, ...(opts.incluir || {}) }
  const itens = (rel.apontamentos || []).filter((a) => inc[a.tipo] !== false)
  const aprox = !!rel.documento?.paginasAproximadas
  const zip = await JSZip.loadAsync(bytes)
  const docPath = 'word/document.xml'
  const docXml = await zip.file(docPath).async('string')
  const date = new Date().toISOString().replace(/\.\d+Z$/, 'Z')

  // Comentários a criar: { pIndex -> [ids] } e o XML de cada um
  let existing = zip.file('word/comments.xml') ? await zip.file('word/comments.xml').async('string') : null
  let nextId = 0
  if (existing) for (const m of existing.matchAll(/<w:comment\b[^>]*w:id="(\d+)"/g)) nextId = Math.max(nextId, Number(m[1]) + 1)
  nextId = Math.max(nextId, 9000)
  const comments = []
  const byPara = new Map()
  const add = (pIndex, paragraphs) => {
    const id = nextId++
    comments.push(commentXml(id, paragraphs, date))
    if (!byPara.has(pIndex)) byPara.set(pIndex, [])
    byPara.get(pIndex).push(id)
  }
  const header = (a) => `[${a.n}] ${a.titulo} — ${STATUS_TXT[a.status] || a.status}`
  const corpo = (a) => [
    a.encontrado ? `Encontrado: ${a.encontrado}` : null,
    a.esperado ? `Esperado: ${a.esperado}` : null,
    a.comoCorrigir ? `Como corrigir: ${a.comoCorrigir}` : null,
    a.referencia ? `Referência: ${a.referencia}` : null,
  ]

  // Primeiro parágrafo com texto: resumo + itens que valem para o documento inteiro
  const comParagrafo = itens.flatMap((a) => a.ocorrencias).filter((o) => o.paragrafo != null)
  const primeiro = (rel.documento?.primeiroParagrafo ?? Math.min(...comParagrafo.map((o) => o.paragrafo), Infinity))
  const gerais = itens.filter((a) => a.abrangencia === 'documento' || a.abrangencia === 'ausente' || !a.ocorrencias.some((o) => o.paragrafo != null))
  const ia = rel.ia
  const resumo = [
    `ValidaSENAI — ${itens.length} apontamento(s) neste arquivo`,
    `Conformidade ABNT + Manual SENAI-SP: ${rel.conformidade?.pontuacao ?? '—'}/100 · Semelhança com fontes: ${rel.plagio?.percentual ?? '—'}% · Indicador de IA: ${ia?.indicador == null ? 'inconclusivo' : `${ia.indicador}/100 (${ia.faixa}), apoio à decisão`}.`,
    'Cada comentário traz o número do apontamento, o que foi encontrado, o esperado e como corrigir. ' + (aprox ? 'Páginas aproximadas (±1).' : ''),
    ...(gerais.length ? ['Valem para o documento inteiro:', ...gerais.map((a) => `[${a.n}] ${a.titulo}: ${a.abrangencia === 'ausente' ? 'não encontrado' : a.encontrado || ''}. ${a.comoCorrigir || ''}`)] : []),
  ]
  const alvoResumo = Number.isFinite(primeiro) ? primeiro : 0

  for (const a of itens) {
    if (gerais.includes(a)) continue
    const occ = a.ocorrencias.filter((o) => o.paragrafo != null)
    if (a.abrangencia === 'geral') {
      add(occ[0].paragrafo, [header(a), `Vale para quase todo o texto (${formatPaginas(a.paginas, aprox)}).`, ...corpo(a)])
      continue
    }
    // um comentário por parágrafo (junta ocorrências do mesmo parágrafo)
    const porP = new Map()
    for (const o of occ) { if (!porP.has(o.paragrafo)) porP.set(o.paragrafo, []); porP.get(o.paragrafo).push(o) }
    const lista = [...porP.entries()]
    lista.slice(0, MAX_POR_ITEM).forEach(([p, os], i) => {
      const pontos = os.map((o) => `${o.trecho && o.modo !== 'paragrafo' ? `“${o.trecho}”` : ''}${o.nota ? `${o.trecho && o.modo !== 'paragrafo' ? ' — ' : ''}${o.nota}` : ''}`).filter(Boolean)
      const extra = i === MAX_POR_ITEM - 1 && lista.length > MAX_POR_ITEM ? `… e mais ${lista.length - MAX_POR_ITEM} parágrafo(s) com o mesmo apontamento (${formatPaginas(a.paginas, aprox)}).` : null
      add(p, [header(a), ...pontos.slice(0, 4).map((t) => `Neste ponto: ${t}`), ...(i === 0 ? corpo(a) : [a.comoCorrigir ? `Como corrigir: ${a.comoCorrigir}` : null]), extra])
    })
  }
  if (itens.length) add(alvoResumo, resumo)

  // Insere as marcas nos parágrafos do corpo
  const bodyOpen = docXml.search(/<w:body\b[^>]*>/)
  const bodyStart = bodyOpen + docXml.slice(bodyOpen).indexOf('>') + 1
  const bodyEnd = docXml.lastIndexOf('</w:body>')
  const body = docXml.slice(bodyStart, bodyEnd)
  const boxes = []
  const masked = body.replace(TXBX_RE, (m) => { boxes.push(m); return `\u0001${boxes.length - 1}\u0001` })
  const re = new RegExp(PARA_RE.source, 'g')
  let out = ''
  let last = 0
  let idx = -1
  let m
  while ((m = re.exec(masked))) {
    idx++
    const ids = byPara.get(idx)
    if (!ids || m[0].endsWith('/>') && !m[1]) continue
    const p = m[0]
    const open = p.indexOf('>') + 1
    let insertAt = open
    const pPr = p.slice(open).match(/^\s*<w:pPr\b[^>]*?(?:\/>|>[\s\S]*?<\/w:pPr>)/)
    if (pPr) insertAt = open + pPr[0].length
    const starts = ids.map((id) => `<w:commentRangeStart w:id="${id}"/>`).join('')
    const ends = ids.map((id) => `<w:commentRangeEnd w:id="${id}"/><w:r><w:rPr><w:rStyle w:val="CommentReference"/></w:rPr><w:commentReference w:id="${id}"/></w:r>`).join('')
    const close = p.lastIndexOf('</w:p>')
    const np = p.slice(0, insertAt) + starts + p.slice(insertAt, close) + ends + p.slice(close)
    out += masked.slice(last, m.index) + np
    last = m.index + p.length
  }
  out += masked.slice(last)
  const restored = out.replace(/\u0001(\d+)\u0001/g, (_, i) => boxes[Number(i)])
  zip.file(docPath, docXml.slice(0, bodyStart) + restored + docXml.slice(bodyEnd))

  // comments.xml, relação e tipo de conteúdo
  if (existing) {
    zip.file('word/comments.xml', existing.replace(/<\/w:comments>\s*$/, comments.join('') + '</w:comments>'))
  } else {
    zip.file('word/comments.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:comments xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${comments.join('')}</w:comments>`)
    const relsPath = 'word/_rels/document.xml.rels'
    let rels = zip.file(relsPath) ? await zip.file(relsPath).async('string') : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>'
    if (!/relationships\/comments"/.test(rels)) {
      rels = rels.replace('</Relationships>', '<Relationship Id="rIdValidaSenaiComments" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="comments.xml"/></Relationships>')
      zip.file(relsPath, rels)
    }
    let ct = await zip.file('[Content_Types].xml').async('string')
    if (!/PartName="\/word\/comments.xml"/.test(ct)) {
      ct = ct.replace('</Types>', '<Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/></Types>')
      zip.file('[Content_Types].xml', ct)
    }
  }
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}
