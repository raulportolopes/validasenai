import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import JSZip from 'jszip'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { PDFDocument } from 'pdf-lib'
import { extractDocument, analyzeDocument, formatPaginas } from '../src/index.js'
import { annotatePdf, reportPdf } from '../src/annotate/pdf.js'
import { annotateDocx } from '../src/annotate/docx.js'

const S = new URL('../../samples/out/', import.meta.url).pathname
const bytes = (f) => new Uint8Array(fs.readFileSync(S + f))
const analisar = async (f, perfil) => analyzeDocument(await extractDocument(bytes(f), f, { pdfjs }), { perfil })

test('DOCX: página estimada de cada parágrafo bate com o PDF do mesmo trabalho', async () => {
  const d = await extractDocument(bytes('tcc_conforme.docx'), 'tcc_conforme.docx')
  const p = await extractDocument(bytes('tcc_conforme.pdf'), 'tcc_conforme.pdf', { pdfjs })
  let ok = 0, tot = 0, last = 0
  for (const b of p.blocks) {
    const i = d.blocks.findIndex((x, k) => k >= last && x.text.slice(0, 30) === b.text.slice(0, 30))
    if (i < 0) continue
    last = i + 1; tot++
    if (Math.abs(d.blocks[i].page - b.page) <= 1) ok++
  }
  assert.ok(tot > 30 && ok / tot >= 0.95, `${ok}/${tot}`)
})

test('todo apontamento pontual informa a página; números seguem a ordem do trabalho', async () => {
  const rel = await analisar('trabalho_com_problemas.pdf', 'atividade')
  assert.ok(rel.apontamentos.length >= 10)
  rel.apontamentos.forEach((a, i) => assert.equal(a.n, i + 1))
  for (const a of rel.apontamentos.filter((x) => x.abrangencia === 'pontual')) {
    assert.ok(a.paginas.length > 0, `${a.titulo} sem página`)
    for (const o of a.ocorrencias) assert.ok(o.pagina >= 1)
  }
  const cit = rel.apontamentos.find((a) => a.id === 'citacoes_maiusculas')
  assert.ok(cit.ocorrencias.some((o) => o.trecho.includes('Almeida, 2019') && o.caixas?.length))
  const ref = rel.apontamentos.find((a) => a.id === 'ref_autoria')
  assert.deepEqual(ref.paginas, [2])
  assert.match(rel.resumoCopiavel, /Onde: p\. \d/)
})

test('formatPaginas agrupa intervalos e marca páginas aproximadas', () => {
  assert.equal(formatPaginas([3, 4, 5, 8]), 'p. 3–5 e 8')
  assert.equal(formatPaginas([2], true), 'p. ≈2')
})

test('PDF anotado: mantém as páginas do aluno, acrescenta destaques e o resumo no final', async () => {
  const rel = await analisar('trabalho_com_problemas.pdf', 'atividade')
  const out = await annotatePdf(bytes('trabalho_com_problemas.pdf'), rel)
  const pdf = await PDFDocument.load(out)
  assert.ok(pdf.getPageCount() > 2)
  const annots = pdf.getPage(0).node.Annots()
  assert.ok(annots && annots.size() >= 10, 'esperava anotações de realce na página 1')
  const txt = await pdfjs.getDocument({ data: out.slice() }).promise
  const last = await (await txt.getPage(txt.numPages)).getTextContent()
  const first = await (await txt.getPage(3)).getTextContent()
  assert.match(first.items.map((i) => i.str).join(' '), /Relatório de apontamentos/)
  assert.ok(last.items.length > 0)
  const rp = await PDFDocument.load(await reportPdf(rel))
  assert.ok(rp.getPageCount() >= 1)
})

test('DOCX anotado: comentários do Word nos parágrafos apontados, texto preservado', async () => {
  const rel = await analisar('trabalho_com_problemas.docx', 'atividade')
  const out = await annotateDocx(bytes('trabalho_com_problemas.docx'), rel)
  const zip = await JSZip.loadAsync(out)
  const comments = await zip.file('word/comments.xml').async('string')
  const doc = await zip.file('word/document.xml').async('string')
  const n = (comments.match(/<w:comment /g) || []).length
  assert.ok(n >= 10, `${n} comentários`)
  assert.equal((doc.match(/<w:commentRangeStart /g) || []).length, n)
  assert.equal((doc.match(/<w:commentReference /g) || []).length, n)
  assert.match(await zip.file('[Content_Types].xml').async('string'), /comments\+xml/)
  assert.match(await zip.file('word/_rels/document.xml.rels').async('string'), /relationships\/comments/)
  // o texto do aluno continua o mesmo
  const original = await extractDocument(bytes('trabalho_com_problemas.docx'), 'a.docx')
  const anotado = await extractDocument(out, 'a.docx')
  assert.deepEqual(anotado.blocks.map((b) => b.text), original.blocks.map((b) => b.text))
  assert.match(comments, /\[\d+\] Autoria entre parênteses em maiúsculas/)
})
