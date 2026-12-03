/**
 * Apontamentos: lista única e numerada de tudo o que precisa de atenção no
 * trabalho (conformidade, semelhança com fontes e indicador de IA), cada um com
 * as páginas e trechos onde ocorre. A mesma numeração aparece no relatório, no
 * PDF anotado e nos comentários do DOCX.
 */
import { pagesOf, trimEx } from '../locate.js'
import { stripAccents } from '../text.js'
import { MARCADORES, ARTEFATOS } from './ai.js'

/** Localiza no documento os trechos de plágio e os sinais de IA. */
export function locateExtras({ plagio, ia }, doc, seg, L) {
  if (plagio?.trechos) {
    for (const t of plagio.trechos) t.ocorrencia = L.find(t.trecho, { nota: `${t.similaridade}% semelhante a ${t.fonte?.titulo || 'fonte'}` })
    plagio.paginas = pagesOf(plagio.trechos.map((t) => t.ocorrencia))
  }
  if (!ia) return
  const blocks = seg.bodyText && seg.bodyText.length > 400 ? seg.bodyBlocks : doc.blocks
  for (const d of ia.destaques || []) d.ocorrencia = L.find(d.trecho, { modo: 'paragrafo', nota: `${d.indicador}/100 de sinais neste parágrafo` })
  const expr = ia.sinais?.find((s) => s.id === 'expressoes')
  if (expr) {
    const occ = []
    for (const b of blocks) {
      const low = stripAccents(b.text.toLowerCase())
      const sameLen = low.length === b.text.length
      for (const m of MARCADORES) {
        let i = low.indexOf(m)
        while (i >= 0 && occ.length < 80) {
          if (!/[a-z]/.test(low[i - 1] || '')) {
            occ.push(L.block(b, sameLen ? { alvo: b.text.substr(i, m.length), offset: i, trecho: `…${b.text.slice(Math.max(0, i - 40), i + m.length + 40).trim()}…`, nota: `“${b.text.substr(i, m.length)}”` } : { alvo: m, nota: `“${m}”` }))
          }
          i = low.indexOf(m, i + m.length)
        }
      }
    }
    expr.ocorrencias = occ.filter(Boolean).sort((a, b) => (a.pagina ?? 0) - (b.pagina ?? 0) || (a.bloco ?? 0) - (b.bloco ?? 0))
    expr.paginas = pagesOf(expr.ocorrencias)
  }
  const art = []
  for (const [re, desc] of ARTEFATOS) {
    for (const b of doc.blocks) {
      const m = b.text.match(re)
      if (m) art.push(L.block(b, { alvo: m[0], offset: m.index, nota: desc }))
    }
  }
  ia.artefatosOcorrencias = art.filter(Boolean)
  ia.paginas = pagesOf([...(ia.destaques || []).map((d) => d.ocorrencia), ...ia.artefatosOcorrencias])
}

const firstPos = (f) => {
  const o = f.ocorrencias.find((x) => x.pagina != null)
  return o ? [o.pagina, o.bloco ?? 0] : [-1, -1]
}

export function buildFindings(rel) {
  const list = []
  for (const c of rel.conformidade.checks) {
    if (c.status !== 'nao_conforme' && c.status !== 'parcial') continue
    list.push({
      tipo: 'conformidade', id: c.id, categoria: c.categoria, titulo: c.criterio, status: c.status, cor: c.status,
      encontrado: c.encontrado, esperado: c.esperado, detalhe: c.detalhe || null,
      comoCorrigir: c.correcao, referencia: c.fonte, confianca: c.confianca,
      abrangencia: c.ocorrencias.length ? c.abrangencia || 'pontual' : /^estrutura_/.test(c.id) && c.encontrado === 'não encontrado' ? 'ausente' : 'documento',
      ocorrencias: c.ocorrencias, paginas: c.paginas,
    })
  }
  // Semelhança com fontes: um apontamento por fonte
  const porFonte = new Map()
  for (const t of rel.plagio?.trechos || []) {
    const k = t.fonte?.titulo || 'Fonte'
    if (!porFonte.has(k)) porFonte.set(k, { fonte: t.fonte, trechos: [] })
    porFonte.get(k).trechos.push(t)
  }
  let i = 0
  for (const [titulo, g] of porFonte) {
    const max = Math.max(...g.trechos.map((t) => t.similaridade))
    const ocorrencias = g.trechos.map((t) => t.ocorrencia || { pagina: null, modo: 'trecho', trecho: trimEx(t.trecho), nota: `${t.similaridade}% semelhante` }).map((o, j) => ({ ...o, nota: `${g.trechos[j].similaridade}% semelhante` }))
    list.push({
      tipo: 'plagio', id: `plagio-${++i}`, categoria: 'Integridade acadêmica', titulo: `Texto semelhante a “${titulo}”`, status: 'plagio', cor: 'plagio',
      encontrado: `${g.trechos.length} trecho(s) com até ${max}% de semelhança, sem indicação de citação`,
      esperado: 'ideias de terceiros com autor e ano; cópia literal entre aspas, com página',
      comoCorrigir: 'Reescreva com as próprias palavras indicando autor e ano, ou mantenha o original entre aspas com (AUTOR, ano, p. X). Inclua a obra nas Referências.',
      referencia: 'Manual SENAI-SP, 3 Citações (NBR 10520)', url: g.fonte?.url || null,
      abrangencia: 'pontual', ocorrencias, paginas: pagesOf(ocorrencias),
    })
  }
  // Indicador de IA (apoio à decisão)
  const ia = rel.ia
  if (ia) {
    const aviso = 'Indicador de apoio à decisão, não é prova. Use para conversar com o aluno.'
    if (ia.artefatosOcorrencias?.length) list.push({
      tipo: 'ia', id: 'ia-artefatos', categoria: 'Integridade acadêmica', titulo: 'Vestígios de copiar/colar de ferramenta de IA', status: 'ia', cor: 'ia',
      encontrado: ia.artefatos.join('; '), esperado: 'texto autoral; uso de IA declarado quando permitido',
      comoCorrigir: 'Peça ao aluno que explique o trecho e mostre rascunhos/fontes. Se o uso de IA for permitido, oriente a declarar como foi usada.',
      referencia: aviso, abrangencia: 'pontual', ocorrencias: ia.artefatosOcorrencias, paginas: pagesOf(ia.artefatosOcorrencias),
    })
    const dest = (ia.destaques || []).map((d) => d.ocorrencia).filter(Boolean)
    if (dest.length && ia.faixa !== 'baixo') list.push({
      tipo: 'ia', id: 'ia-paragrafos', categoria: 'Integridade acadêmica', titulo: 'Parágrafos com mais sinais de texto gerado por IA', status: 'ia', cor: 'ia',
      encontrado: `indicador geral ${ia.indicador ?? '—'}/100 (${ia.faixa})`, esperado: 'texto com dados, exemplos e experiências do próprio aluno',
      comoCorrigir: 'Converse com o aluno sobre esses parágrafos: peça que explique o raciocínio, apresente fontes e reescreva com exemplos da própria prática.',
      referencia: aviso, abrangencia: 'pontual', ocorrencias: dest, paginas: pagesOf(dest),
    })
    const expr = ia.sinais?.find((s) => s.id === 'expressoes')
    if (expr?.ocorrencias?.length && (ia.faixa === 'moderado' || ia.faixa === 'elevado')) list.push({
      tipo: 'ia', id: 'ia-expressoes', categoria: 'Integridade acadêmica', titulo: 'Expressões típicas de texto gerado por IA', status: 'ia', cor: 'ia',
      encontrado: expr.leitura, esperado: 'linguagem própria, sem fórmulas repetidas',
      comoCorrigir: 'Oriente a reduzir conectivos e fórmulas genéricas ("vale ressaltar", "além disso", "desempenha um papel crucial") e a escrever de forma direta.',
      referencia: aviso, abrangencia: 'pontual', ocorrencias: expr.ocorrencias, paginas: expr.paginas,
    })
  }
  list.sort((a, b) => {
    const [pa, ba] = firstPos(a), [pb, bb] = firstPos(b)
    return pa - pb || ba - bb
  })
  list.forEach((f, k) => { f.n = k + 1 })
  return list
}

/** Apontamentos agrupados por página (para a visão "Por página"). */
export function findingsByPage(apontamentos) {
  const pages = new Map()
  const gerais = []
  for (const f of apontamentos) {
    if (!f.ocorrencias.some((o) => o.pagina != null) || f.abrangencia !== 'pontual') { gerais.push({ f, ocorrencias: [] }); continue }
    for (const o of f.ocorrencias) {
      if (o.pagina == null) continue
      if (!pages.has(o.pagina)) pages.set(o.pagina, new Map())
      const m = pages.get(o.pagina)
      if (!m.has(f.n)) m.set(f.n, { f, ocorrencias: [] })
      m.get(f.n).ocorrencias.push(o)
    }
  }
  return {
    gerais,
    paginas: [...pages.entries()].sort((a, b) => a[0] - b[0]).map(([pagina, m]) => ({ pagina, itens: [...m.values()].sort((a, b) => a.f.n - b.f.n) })),
  }
}
