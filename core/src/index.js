/**
 * @validasenai/core — motor de análise isomórfico (Node e navegador).
 *
 *  extractDocument()  -> lê PDF/DOCX/TXT e gera o modelo normalizado do documento
 *  analyzeDocument()  -> Fluxo 1: conformidade + plágio + IA + plano de melhorias
 *  compareBatch()     -> Fluxo 2: matriz de similaridade da turma
 *  comparePairDetail()-> trechos coincidentes de um par, lado a lado
 */
import { extractDocx } from './extract/docx.js'
import { extractPdf } from './extract/pdf.js'
import { segment } from './text.js'
import { getProfile, listProfiles, PROFILES } from './profiles.js'
import { runConformity } from './analysis/conformity.js'
import { similarityMatrix, pairDetail, DEFAULT_THRESHOLDS } from './analysis/similarity.js'
import { checkExternalSimilarity, corpusLocalProvider } from './analysis/web.js'
import { estimateAI } from './analysis/ai.js'
import { buildImprovementPlan, buildCopyableSummary } from './analysis/improvements.js'

export { listProfiles, getProfile, PROFILES, DEFAULT_THRESHOLDS, corpusLocalProvider, segment }
export const VERSION = '0.1.0'

export function extractText(data, fileName = 'texto.txt') {
  const text = typeof data === 'string' ? data : new TextDecoder('utf-8').decode(data)
  const blocks = text.split(/\r?\n\s*\r?\n|\r?\n(?=\s*\d+(\.\d+)*\s+[A-ZÀ-Ú])/).filter(Boolean).map((t, i) => ({ text: t.replace(/\s+/g, ' ').trim(), index: i, chars: t.length })).filter((b) => b.text)
  return { fileName, format: 'txt', pageCount: null, page: null, margins: null, blocks, pageNumbering: null, measurementNotes: ['TXT: só é possível verificar estrutura, citações e referências (sem formatação).'] }
}

export async function extractDocument(data, fileName, { pdfjs } = {}) {
  const ext = (fileName.split('.').pop() || '').toLowerCase()
  if (ext === 'docx') return extractDocx(data, fileName)
  if (ext === 'pdf') return extractPdf(data, fileName, pdfjs)
  if (ext === 'txt' || ext === 'md') return extractText(data, fileName)
  if (ext === 'doc') throw new Error('Arquivos .doc (Word 97-2003) não são suportados. Salve como .docx ou PDF.')
  throw new Error(`Formato não suportado: .${ext}. Envie PDF ou DOCX.`)
}

/** Texto usado para similaridade/IA (corpo textual, sem pré-textuais e referências). */
export function analysisText(doc, seg = segment(doc)) {
  return seg.bodyText && seg.bodyText.length > 400 ? seg.bodyText : doc.blocks.map((b) => b.text).join('\n\n')
}

/**
 * Fluxo 1 — análise individual.
 * @param {object} doc modelo retornado por extractDocument
 * @param {{perfil?: string, provedores?: Array, revisorIA?: Function}} opts
 */
export async function analyzeDocument(doc, opts = {}) {
  const profile = getProfile(opts.perfil)
  const seg = segment(doc)
  const conformidade = runConformity(doc, seg, profile)
  const texto = analysisText(doc, seg)
  const plagio = await checkExternalSimilarity(texto, opts.provedores || [])
  const ia = await estimateAI(texto, { paragraphs: texto.split(/\n{2,}/), revisorExterno: opts.revisorIA })
  const rel = {
    versao: VERSION,
    geradoEm: new Date().toISOString(),
    perfil: { id: profile.id, nome: profile.nome },
    documento: {
      arquivo: doc.fileName,
      formato: doc.format,
      paginas: doc.pageCount,
      palavras: texto.split(/\s+/).filter(Boolean).length,
      margens: doc.margins,
      paginacao: doc.pageNumbering ? { encontrada: doc.pageNumbering.found, posicao: doc.pageNumbering.position } : null,
      titulos: seg.headings.map((h) => ({ texto: h.block.text, nivel: h.level, numerado: h.numbered })),
      referencias: seg.references.length,
      observacoesMedicao: doc.measurementNotes,
    },
    conformidade,
    plagio,
    ia,
  }
  rel.melhorias = buildImprovementPlan(conformidade, plagio, ia)
  rel.resumoCopiavel = buildCopyableSummary(rel)
  return rel
}

/**
 * Fluxo 2 — comparação da turma.
 * @param {Array<{id, nome, doc}>} items documentos já extraídos
 */
export function compareBatch(items, opts = {}) {
  const docs = items.map((it) => ({ id: it.id, nome: it.nome, texto: analysisText(it.doc) }))
  const r = similarityMatrix(docs, opts)
  return { ...r, textos: Object.fromEntries(docs.map((d) => [d.id, d.texto])) }
}

export function comparePairDetail(textos, idA, idB, nomes = {}, opts = {}) {
  const all = Object.entries(textos).map(([id, texto]) => ({ id, nome: nomes[id] || id, texto }))
  const a = all.find((d) => d.id === idA)
  const b = all.find((d) => d.id === idB)
  if (!a || !b) throw new Error('Par de documentos não encontrado.')
  return pairDetail(a, b, opts, all)
}
