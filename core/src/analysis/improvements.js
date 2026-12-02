/**
 * Plano de melhorias: transforma as não conformidades em recomendações
 * didáticas, ordenadas por prioridade, prontas para virar feedback ao aluno.
 */

const PRIORIDADE_POR_CHECK = {
  estrutura_introducao: 'alta', estrutura_conclusao: 'alta', estrutura_referencias: 'alta', estrutura_desenvolvimento: 'alta',
  citacoes_presenca: 'alta', citacoes_referencias: 'alta', citacoes_diretas: 'alta',
  margens: 'media', fonte: 'media', espacamento: 'media', estrutura_resumo: 'media', resumo_extensao: 'media',
  ref_autoria: 'media', ref_online: 'media', ref_ordem: 'media', ref_data: 'media', secoes_indicativo: 'media',
  estrutura_capa: 'media', estrutura_folhaRosto: 'media', estrutura_sumario: 'media', estrutura_abstract: 'media', paginacao: 'media',
}
const ORDEM = { alta: 0, media: 1, baixa: 2 }

export function buildImprovementPlan(conformidade, plagio, ia) {
  const itens = []
  for (const c of conformidade.checks) {
    if (c.status !== 'nao_conforme' && c.status !== 'parcial') continue
    let prioridade = PRIORIDADE_POR_CHECK[c.id] || 'baixa'
    if (c.status === 'parcial' && prioridade === 'alta') prioridade = 'media'
    else if (c.status === 'parcial' && prioridade === 'media') prioridade = 'baixa'
    itens.push({
      id: c.id,
      prioridade,
      categoria: c.categoria,
      titulo: c.criterio,
      problema: [c.encontrado, c.detalhe].filter(Boolean).join(' — '),
      exemplos: c.exemplos || [],
      comoCorrigir: c.correcao,
      esperado: c.esperado,
      referencia: c.fonte,
    })
  }
  if (plagio?.trechos?.length) {
    itens.push({
      id: 'plagio', prioridade: 'alta', categoria: 'Integridade acadêmica',
      titulo: 'Trechos semelhantes a fontes externas',
      problema: `${plagio.trechos.length} trecho(s) com alta semelhança a outras fontes sem indicação de citação.`,
      exemplos: plagio.trechos.slice(0, 2).map((t) => `“${t.trecho.slice(0, 140)}…” (${t.similaridade}% — ${t.fonte.titulo})`),
      comoCorrigir: 'Reescreva com suas palavras (citação indireta) indicando autor e ano, ou mantenha o texto original entre aspas com (AUTOR, ano, p. X). Inclua a obra nas Referências.',
      esperado: 'Toda ideia de terceiros identificada por citação',
      referencia: 'Manual SENAI-SP, 3 Citações (NBR 10520)',
    })
  }
  if (ia && (ia.faixa === 'elevado' || ia.artefatos?.length)) {
    itens.push({
      id: 'ia', prioridade: ia.artefatos?.length ? 'alta' : 'media', categoria: 'Integridade acadêmica',
      titulo: 'Conversar sobre o processo de escrita',
      problema: ia.artefatos?.length ? `Foram encontrados vestígios de copiar/colar de ferramentas: ${ia.artefatos.join('; ')}.` : 'O texto apresenta vários sinais estilísticos frequentes em textos gerados por IA.',
      exemplos: ia.destaques?.slice(0, 1).map((d) => d.trecho) || [],
      comoCorrigir: 'Sugestão ao professor: peça ao aluno que explique oralmente as escolhas do trabalho, apresente rascunhos/fontes e reescreva os trechos destacados com exemplos da própria prática. Se o uso de IA for permitido, oriente a declarar como foi usada.',
      esperado: 'Texto autoral, com dados e experiências do próprio aluno',
      referencia: 'Indicador de apoio (não é prova)',
    })
  }
  return itens.sort((a, b) => ORDEM[a.prioridade] - ORDEM[b.prioridade])
}

/** Resumo em texto simples, pronto para copiar no sistema acadêmico. */
export function buildCopyableSummary(rel) {
  const L = []
  L.push(`Feedback do trabalho: ${rel.documento.arquivo}`)
  L.push(`Perfil avaliado: ${rel.perfil.nome} (ABNT + Manual SENAI-SP)`)
  L.push('')
  L.push(`Conformidade de formatação e normas: ${rel.conformidade.pontuacao ?? '—'}/100`)
  for (const c of rel.conformidade.categorias) L.push(`  • ${c.nome}: ${c.pontuacao}/100 (${c.conformes}/${c.total} itens conformes)`)
  if (rel.plagio) L.push(`Similaridade com fontes externas: ${rel.plagio.percentual}% do texto (${rel.plagio.trechos.length} trecho(s))`)
  if (rel.ia) L.push(`Indicador de uso de IA: ${rel.ia.indicador == null ? 'inconclusivo (texto curto)' : `${rel.ia.indicador}/100 — ${rel.ia.faixa}`} (apoio à decisão, não é prova)`)
  L.push('')
  L.push('O que melhorar (por prioridade):')
  const pr = { alta: 'ALTA', media: 'MÉDIA', baixa: 'BAIXA' }
  rel.melhorias.slice(0, 12).forEach((m, i) => {
    L.push(`${i + 1}. [${pr[m.prioridade]}] ${m.titulo}`)
    L.push(`   Problema: ${m.problema}`)
    L.push(`   Como corrigir: ${m.comoCorrigir}`)
  })
  if (rel.melhorias.length > 12) L.push(`... e mais ${rel.melhorias.length - 12} item(ns) de menor prioridade.`)
  L.push('')
  L.push('Gerado pelo ValidaSENAI. Itens marcados como estimados devem ser conferidos no arquivo original.')
  return L.join('\n')
}
