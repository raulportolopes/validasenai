import express from 'express'
import multer from 'multer'
import path from 'node:path'
import fs from 'node:fs'
import crypto from 'node:crypto'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import {
  extractDocument, analyzeDocument, compareBatch, comparePairDetail,
  listProfiles, corpusLocalProvider, VERSION, analysisText,
} from '@validasenai/core'
import { config as defaultConfig } from './config.js'
import { CorpusStore } from './corpus.js'
import { braveSearchProvider } from './providers/braveSearch.js'
import { llmReviewer } from './providers/llmReviewer.js'

const ACCEPTED = /\.(pdf|docx|txt)$/i
// Nomes de arquivo chegam em latin1 pelo multipart: corrige acentos
const fixName = (n) => { try { return Buffer.from(n, 'latin1').toString('utf8') } catch { return n } }

export function createApp(cfg = defaultConfig) {
  const app = express()
  const corpus = new CorpusStore(cfg.corpusDir)
  const upload = multer({
    storage: multer.memoryStorage(), // arquivos processados em memória; nada é gravado em disco
    limits: { fileSize: cfg.maxFileMb * 1024 * 1024, files: cfg.maxBatchFiles },
    fileFilter: (_req, file, cb) => cb(ACCEPTED.test(fixName(file.originalname)) ? null : new Error('Envie arquivos PDF, DOCX ou TXT.'), ACCEPTED.test(fixName(file.originalname))),
  })
  const batches = new Map() // id -> { criadoEm, textos, nomes } (memória, expira em 2 h)
  const gc = () => { const lim = Date.now() - 2 * 3600e3; for (const [k, v] of batches) if (v.criadoEm < lim) batches.delete(k) }

  app.use(express.json({ limit: '5mb' }))

  const providers = () => [
    corpusLocalProvider(corpus.list()),
    braveSearchProvider({ apiKey: cfg.braveApiKey, maxQueries: cfg.webMaxQueries }),
  ]

  app.get('/api/saude', (_req, res) => {
    res.json({
      ok: true, versao: VERSION, modo: 'servidor',
      integracoes: {
        acervoLocal: { status: corpus.list().length ? 'ativo' : 'vazio', tipo: 'local' },
        buscaWeb: { status: cfg.braveApiKey ? 'ativo' : 'nao_configurado', tipo: 'externa', provedor: 'Brave Search API' },
        revisorIA: { status: cfg.llmReviewerUrl ? 'ativo' : 'nao_configurado', tipo: 'externa' },
      },
    })
  })

  app.get('/api/perfis', (_req, res) => res.json(listProfiles()))

  // ---------- Fluxo 1: análise individual
  app.post('/api/analises/individual', upload.single('arquivo'), async (req, res, next) => {
    try {
      if (!req.file) return res.status(400).json({ erro: 'Nenhum arquivo enviado (campo "arquivo").' })
      const nome = fixName(req.file.originalname)
      const doc = await extractDocument(new Uint8Array(req.file.buffer), nome, { pdfjs })
      const rel = await analyzeDocument(doc, {
        perfil: req.body.perfil,
        provedores: providers(),
        revisorIA: llmReviewer({ url: cfg.llmReviewerUrl, token: cfg.llmReviewerToken }),
      })
      res.json(rel)
    } catch (e) { next(e) }
  })

  // ---------- Fluxo 2: comparação da turma
  app.post('/api/analises/turma', upload.array('arquivos'), async (req, res, next) => {
    try {
      const files = req.files || []
      if (files.length < 2) return res.status(400).json({ erro: 'Envie pelo menos 2 trabalhos para comparar.' })
      const items = []
      const falhas = []
      for (const [i, f] of files.entries()) {
        const nome = fixName(f.originalname)
        try {
          items.push({ id: `d${i + 1}`, nome, doc: await extractDocument(new Uint8Array(f.buffer), nome, { pdfjs }) })
        } catch (e) { falhas.push({ arquivo: nome, erro: e.message }) }
      }
      const opts = parseBatchOpts(req.body)
      const r = compareBatch(items, opts)
      const id = crypto.randomUUID()
      gc()
      batches.set(id, { criadoEm: Date.now(), textos: r.textos, nomes: Object.fromEntries(r.documentos.map((d) => [d.id, d.nome])), opts })
      const { textos, ...semTextos } = r
      void textos
      res.json({ id, ...semTextos, falhas })
    } catch (e) { next(e) }
  })

  app.get('/api/analises/turma/:id/par', (req, res) => {
    const b = batches.get(req.params.id)
    if (!b) return res.status(404).json({ erro: 'Comparação expirada. Envie os arquivos novamente.' })
    try {
      res.json(comparePairDetail(b.textos, req.query.a, req.query.b, b.nomes, b.opts))
    } catch (e) { res.status(400).json({ erro: e.message }) }
  })

  // ---------- Acervo local (fontes para comparação de plágio)
  app.get('/api/acervo', (_req, res) => res.json(corpus.list().map(({ texto, ...m }) => ({ ...m, palavras: texto.split(/\s+/).length }))))
  app.post('/api/acervo', upload.single('arquivo'), async (req, res, next) => {
    try {
      let texto = req.body.texto
      if (req.file) {
        const doc = await extractDocument(new Uint8Array(req.file.buffer), fixName(req.file.originalname), { pdfjs })
        texto = doc.blocks.map((b) => b.text).join('\n\n') || analysisText(doc)
      }
      res.status(201).json(corpus.add({ titulo: req.body.titulo || (req.file && fixName(req.file.originalname)), tipo: req.body.tipo, url: req.body.url || null, texto }))
    } catch (e) { next(e) }
  })
  app.delete('/api/acervo/:id', (req, res) => res.status(corpus.remove(req.params.id) ? 204 : 404).end())

  // ---------- Frontend compilado (produção)
  const dist = path.resolve(new URL('.', import.meta.url).pathname, '../../web/dist')
  if (fs.existsSync(dist)) {
    app.use(express.static(dist))
    app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')))
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : err.status || 400
    res.status(status).json({ erro: err.code === 'LIMIT_FILE_SIZE' ? `Arquivo maior que ${cfg.maxFileMb} MB.` : err.message || 'Erro ao processar o arquivo.' })
  })
  return app
}

function parseBatchOpts(body = {}) {
  const num = (v, d) => (v === undefined || v === '' ? d : Number(v))
  return {
    limiares: { atencao: num(body.limiarAtencao, 30), alta: num(body.limiarAlta, 60) },
    ignorarCitacoes: body.ignorarCitacoes !== 'false',
    ignorarModelo: body.ignorarModelo !== 'false',
    limiteModelo: num(body.limiteModelo, 0.5),
  }
}
