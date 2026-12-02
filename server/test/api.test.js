import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createApp } from '../src/app.js'

const SAMPLES = new URL('../../samples/out/', import.meta.url).pathname
let server, base
before(async () => {
  const corpusDir = fs.mkdtempSync(path.join(os.tmpdir(), 'corpus-'))
  fs.copyFileSync(new URL('../data/corpus/exemplos.json', import.meta.url).pathname, path.join(corpusDir, 'exemplos.json'))
  server = createApp({ port: 0, maxFileMb: 20, maxBatchFiles: 60, corpusDir, braveApiKey: '', llmReviewerUrl: '' }).listen(0)
  base = `http://127.0.0.1:${server.address().port}`
})
after(() => server.close())

const form = (files, field, extra = {}) => {
  const fd = new FormData()
  for (const f of files) fd.append(field, new Blob([fs.readFileSync(f)]), path.basename(f))
  for (const [k, v] of Object.entries(extra)) fd.append(k, v)
  return fd
}

test('saúde informa integrações externas como não configuradas', async () => {
  const r = await (await fetch(`${base}/api/saude`)).json()
  assert.equal(r.ok, true)
  assert.equal(r.integracoes.buscaWeb.status, 'nao_configurado')
})

test('análise individual: TCC conforme tem pontuação alta', async () => {
  const res = await fetch(`${base}/api/analises/individual`, { method: 'POST', body: form([SAMPLES + 'tcc_conforme.pdf'], 'arquivo', { perfil: 'monografia' }) })
  assert.equal(res.status, 200)
  const r = await res.json()
  assert.ok(r.conformidade.pontuacao >= 90, `pontuação ${r.conformidade.pontuacao}`)
  assert.equal(r.plagio.trechos.length, 0)
})

test('análise individual: trabalho com problemas aponta falhas, plágio do acervo e sinais de IA', async () => {
  const res = await fetch(`${base}/api/analises/individual`, { method: 'POST', body: form([SAMPLES + 'trabalho_com_problemas.docx'], 'arquivo', { perfil: 'atividade' }) })
  const r = await res.json()
  assert.ok(r.conformidade.pontuacao < 60)
  const ids = r.conformidade.checks.filter((c) => c.status === 'nao_conforme').map((c) => c.id)
  for (const id of ['margens', 'fonte', 'espacamento', 'secoes_indicativo', 'citacoes_maiusculas', 'ref_online']) assert.ok(ids.includes(id), id)
  assert.ok(r.plagio.trechos.length >= 1)
  assert.ok(['moderado', 'elevado'].includes(r.ia.faixa))
  assert.ok(r.melhorias[0].prioridade === 'alta')
})

test('comparação da turma encontra o par copiado e detalha os trechos', async () => {
  const dir = SAMPLES + 'turma/'
  const files = fs.readdirSync(dir).map((f) => dir + f)
  const r = await (await fetch(`${base}/api/analises/turma`, { method: 'POST', body: form(files, 'arquivos') })).json()
  assert.equal(r.documentos.length, 5)
  const top = r.pares[0]
  assert.equal(top.nivel, 'alta')
  const names = [top.a, top.b].map((id) => r.documentos.find((d) => d.id === id).nome).sort()
  assert.deepEqual(names, ['aluno_ana_souza.docx', 'aluno_bruno_lima.docx'])
  const par = await (await fetch(`${base}/api/analises/turma/${r.id}/par?a=${top.a}&b=${top.b}`)).json()
  assert.ok(par.trechos[0].palavras > 100)
})

test('rejeita formato não suportado', async () => {
  const fd = new FormData()
  fd.append('arquivo', new Blob(['x']), 'trabalho.odt')
  const res = await fetch(`${base}/api/analises/individual`, { method: 'POST', body: fd })
  assert.equal(res.status, 400)
})
