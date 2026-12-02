import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { extractDocument, analyzeDocument, compareBatch } from '../src/index.js'
import { extractCitations } from '../src/analysis/conformity.js'
import { estimateAI } from '../src/analysis/ai.js'

const S = new URL('../../samples/out/', import.meta.url).pathname
const load = (f) => extractDocument(new Uint8Array(fs.readFileSync(S + f)), f, { pdfjs })

test('DOCX: lê margens, fonte e espaçamento declarados', async () => {
  const d = await load('tcc_conforme.docx')
  assert.deepEqual([d.margins.superior, d.margins.esquerda, d.margins.inferior, d.margins.direita], [3, 3, 2, 2])
  const body = d.blocks.find((b) => b.text.startsWith('A manutenção industrial'))
  assert.equal(body.font, 'Arial'); assert.equal(body.sizePt, 12); assert.equal(body.lineSpacing, 1.5); assert.equal(body.align, 'justify')
})

test('PDF: mede margens e entrelinha com tolerância', async () => {
  const d = await load('tcc_conforme.pdf')
  assert.ok(Math.abs(d.margins.esquerda - 3) < 0.3 && Math.abs(d.margins.direita - 2) < 0.3)
  const body = d.blocks.find((b) => b.text.startsWith('A manutenção industrial'))
  assert.ok(Math.abs(body.lineSpacing - 1.5) < 0.15)
  assert.equal(d.pageNumbering.position, 'superior-direita')
})

test('PDF e DOCX do mesmo trabalho chegam a diagnósticos equivalentes', async () => {
  const a = await analyzeDocument(await load('tcc_conforme.docx'), { perfil: 'monografia' })
  const b = await analyzeDocument(await load('tcc_conforme.pdf'), { perfil: 'monografia' })
  assert.ok(Math.abs(a.conformidade.pontuacao - b.conformidade.pontuacao) <= 5)
})

test('citações: reconhece formatos autor-data', () => {
  const c = extractCitations('Segundo Silva (2018), algo. Outro dado (SOUZA; LIMA, 2020, p. 12). Errado (Costa, 2019). Ver (SCHMIDT, 1997 apud ZANARDI, 2002, p.16).')
  assert.equal(c.length, 4)
  assert.equal(c.find((x) => x.texto.includes('Costa')).maiusculas, false)
  assert.equal(c.find((x) => x.texto.includes('SOUZA')).temPagina, true)
})

test('IA: texto curto é inconclusivo; artefatos de chatbot elevam o indicador', async () => {
  assert.equal((await estimateAI('Texto curto demais para avaliar.')).faixa, 'inconclusivo')
  const longo = Array(40).fill('Claro! Aqui está um texto sobre manutenção. Além disso, vale ressaltar que a manutenção desempenha um papel fundamental.').join(' ')
  const r = await estimateAI(longo)
  assert.ok(r.artefatos.length >= 1 && r.indicador >= 65)
})

test('turma: desconta o modelo do professor e acusa o par copiado', async () => {
  const dir = S + 'turma/'
  const items = await Promise.all(fs.readdirSync(dir).map(async (f, i) => ({ id: `d${i}`, nome: f, doc: await extractDocument(new Uint8Array(fs.readFileSync(dir + f)), f) })))
  const r = compareBatch(items)
  assert.ok(r.modelo.shingles > 0)
  assert.equal(r.pares[0].nivel, 'alta')
  assert.ok(r.pares.slice(2).every((p) => p.nivel === 'ok'))
})
