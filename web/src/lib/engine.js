/**
 * Camada de acesso ao motor de análise.
 *
 * - Modo "servidor": usa a API (/api/...). Habilita busca web e revisor de IA
 *   externos, quando configurados no servidor.
 * - Modo "navegador": se a API não responder, o MESMO motor (@validasenai/core)
 *   roda no próprio navegador. Nada sai do computador do professor; só as
 *   verificações locais ficam disponíveis (sem busca web).
 */
import * as core from '@validasenai/core'
import corpusPadrao from '../../../server/data/corpus/exemplos.json'

let pdfjsPromise = null
async function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]).then(([pdfjs, worker]) => {
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default
      return pdfjs
    })
  }
  return pdfjsPromise
}

export async function detectMode() {
  try {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 2500)
    const r = await fetch('api/saude', { signal: ctrl.signal })
    clearTimeout(t)
    if (r.ok) {
      const j = await r.json()
      if (j && j.ok) return { modo: 'servidor', saude: j }
    }
  } catch { /* sem API: modo navegador */ }
  return {
    modo: 'navegador',
    saude: {
      integracoes: {
        acervoLocal: { status: 'ativo', tipo: 'local' },
        buscaWeb: { status: 'indisponivel', tipo: 'externa', provedor: 'requer servidor com chave de API' },
        revisorIA: { status: 'indisponivel', tipo: 'externa' },
      },
    },
  }
}

// ---------------------------------------------------------------- acervo local
const LS_KEY = 'validasenai.acervo'
export function acervoLocal() {
  let extra = []
  try { extra = JSON.parse(localStorage.getItem(LS_KEY) || '[]') } catch { /* sem localStorage */ }
  return [...corpusPadrao.map((s, i) => ({ id: `padrao-${i}`, padrao: true, ...s })), ...extra]
}
export function salvarAcervoLocal(item) {
  const extra = acervoLocal().filter((s) => !s.padrao)
  extra.push({ id: `local-${Date.now()}`, ...item })
  try { localStorage.setItem(LS_KEY, JSON.stringify(extra)) } catch { throw new Error('Não foi possível salvar no navegador.') }
}
export function removerAcervoLocal(id) {
  const extra = acervoLocal().filter((s) => !s.padrao && s.id !== id)
  try { localStorage.setItem(LS_KEY, JSON.stringify(extra)) } catch { /* ignora */ }
}

// ---------------------------------------------------------------- operações
async function apiJson(res) {
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(j.erro || `Erro ${res.status}`)
  return j
}

export async function extrairNoNavegador(file) {
  const buf = new Uint8Array(await file.arrayBuffer())
  const pdfjs = file.name.toLowerCase().endsWith('.pdf') ? await loadPdfjs() : undefined
  return core.extractDocument(buf, file.name, { pdfjs })
}

export async function analisarIndividual(modo, { file, modelo }, perfil) {
  if (modo === 'servidor' && file) {
    const fd = new FormData()
    fd.append('arquivo', file)
    fd.append('perfil', perfil)
    return apiJson(await fetch('api/analises/individual', { method: 'POST', body: fd }))
  }
  const doc = modelo || (await extrairNoNavegador(file))
  return core.analyzeDocument(doc, { perfil, provedores: [core.corpusLocalProvider(acervoLocal())] })
}

export async function compararTurma(modo, { files, modelos }, opts) {
  if (modo === 'servidor' && files) {
    const fd = new FormData()
    for (const f of files) fd.append('arquivos', f)
    fd.append('limiarAtencao', opts.limiares.atencao)
    fd.append('limiarAlta', opts.limiares.alta)
    fd.append('ignorarCitacoes', String(opts.ignorarCitacoes))
    fd.append('ignorarModelo', String(opts.ignorarModelo))
    const r = await apiJson(await fetch('api/analises/turma', { method: 'POST', body: fd }))
    return { ...r, modo: 'servidor' }
  }
  const items = []
  const falhas = []
  const fonte = modelos || files
  for (const [i, f] of fonte.entries()) {
    try {
      const doc = modelos ? f : await extrairNoNavegador(f)
      items.push({ id: `d${i + 1}`, nome: doc.fileName, doc })
    } catch (e) { falhas.push({ arquivo: f.name || f.fileName, erro: e.message }) }
  }
  const r = core.compareBatch(items, opts)
  return { ...r, falhas, modo: 'navegador', opts }
}

export async function detalharPar(lote, a, b) {
  if (lote.modo === 'servidor') return apiJson(await fetch(`api/analises/turma/${lote.id}/par?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`))
  const nomes = Object.fromEntries(lote.documentos.map((d) => [d.id, d.nome]))
  return core.comparePairDetail(lote.textos, a, b, nomes, lote.opts)
}

// ---------------------------------------------------------------- exemplos
const EXEMPLOS = {
  individual: [
    { arquivo: 'tcc_conforme.pdf', titulo: 'TCC bem formatado (PDF)', perfil: 'monografia' },
    { arquivo: 'trabalho_com_problemas.docx', titulo: 'Trabalho com vários problemas (DOCX)', perfil: 'atividade' },
  ],
  turma: ['aluno_ana_souza.docx', 'aluno_bruno_lima.docx', 'aluno_carla_mendes.docx', 'aluno_diego_rocha.docx', 'aluno_elisa_prado.docx'],
}
export { EXEMPLOS }

/** Carrega um exemplo: arquivo real (modo servidor) ou modelo pré-extraído (modo navegador). */
export async function carregarExemplo(modo, arquivo, pasta = '') {
  if (modo === 'servidor') {
    const r = await fetch(`exemplos/${pasta}${arquivo}`)
    if (r.ok) return { file: new File([await r.blob()], arquivo) }
  }
  const r = await fetch(`exemplos/modelos/${arquivo}.json`)
  if (!r.ok) throw new Error('Exemplo indisponível nesta instalação. Rode "npm run samples".')
  return { modelo: await r.json(), original: origemUrl(`exemplos/${pasta}${arquivo}`, arquivo) }
}

// ---------------------------------------------------------------- trabalho anotado
/** Referência ao arquivo original do aluno (para gerar a versão anotada no navegador). */
export function origemArquivo(file) {
  return { nome: file.name, bytes: async () => new Uint8Array(await file.arrayBuffer()) }
}
function origemUrl(url, nome) {
  return {
    nome,
    bytes: async () => {
      const r = await fetch(url)
      if (!r.ok) throw new Error('Arquivo original do exemplo indisponível.')
      return new Uint8Array(await r.arrayBuffer())
    },
  }
}

function salvarArquivo(bytes, nome, tipo) {
  const url = URL.createObjectURL(new Blob([bytes], { type: tipo }))
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
const baseNome = (n) => (n || 'trabalho').replace(/\.[^.]+$/, '')

/**
 * Gera e baixa o próprio trabalho do aluno com as marcações:
 * PDF -> destaques, números na margem e resumo no final; DOCX -> comentários do Word.
 * Tudo é feito no navegador: o arquivo não é enviado a nenhum lugar.
 */
export async function baixarAnotado(rel, origem, opts = {}) {
  const bytes = await origem.bytes()
  const ext = (origem.nome.split('.').pop() || '').toLowerCase()
  if (ext === 'pdf') {
    const { annotatePdf } = await import('@validasenai/core/src/annotate/pdf.js')
    salvarArquivo(await annotatePdf(bytes, rel, opts), `${baseNome(origem.nome)}_anotado_ValidaSENAI.pdf`, 'application/pdf')
  } else if (ext === 'docx') {
    const { annotateDocx } = await import('@validasenai/core/src/annotate/docx.js')
    salvarArquivo(await annotateDocx(bytes, rel, opts), `${baseNome(origem.nome)}_anotado_ValidaSENAI.docx`, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
  } else {
    throw new Error('O arquivo anotado está disponível para PDF e DOCX.')
  }
}

/** Baixa só o relatório de apontamentos em PDF (com páginas e explicações). */
export async function baixarRelatorioPdf(rel, opts = {}) {
  const { reportPdf } = await import('@validasenai/core/src/annotate/pdf.js')
  salvarArquivo(await reportPdf(rel, opts), `${baseNome(rel.documento.arquivo)}_relatorio_ValidaSENAI.pdf`, 'application/pdf')
}

export const perfis = core.listProfiles()
export const PROFILES = core.PROFILES
export const ELEMENTOS_DICAS = null
