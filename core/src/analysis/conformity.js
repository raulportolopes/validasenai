/**
 * Conformidade ABNT + Manual SENAI-SP: regras DETERMINÍSTICAS, executadas
 * localmente, sem nenhuma integração externa.
 */
import { ELEMENTOS } from '../profiles.js'
import { FONT_EQUIVALENTS } from '../extract/pdf.js'
import { PATTERNS as RE, words, stripAccents, isUpper } from '../text.js'
import { createLocator, pagesOf } from '../locate.js'

const STATUS_VALUE = { conforme: 1, parcial: 0.5, nao_conforme: 0 }
const fmt = (n, d = 2) => (n == null ? '—' : Number(n).toFixed(d).replace('.', ','))
const pctTxt = (x) => `${Math.round(x * 100)}%`
const ALIGN_PT = { left: 'à esquerda', right: 'à direita', center: 'centralizado', justify: 'justificado', both: 'justificado' }

function check(o) {
  return {
    peso: 1,
    exemplos: [],
    confianca: 'exata',
    ...o,
  }
}

/** Blocos de corpo "comuns" (parágrafos de texto corrido). */
function textParagraphs(seg, doc) {
  return seg.bodyBlocks.filter((b) =>
    !RE.caption.test(b.text) && !RE.fonte.test(b.text) && !/^[a-z]\)\s/.test(b.text) &&
    (doc.format === 'pdf' ? b.lineCount >= 2 : b.chars >= 120) &&
    (b.leftIndentCm ?? 0) < 2.5 && (b.sizePt ?? 12) >= 11)
}

function share(items, pred, weight = (b) => b.chars || b.text.length) {
  let ok = 0, tot = 0
  for (const it of items) { const w = weight(it); tot += w; if (pred(it)) ok += w }
  return tot ? ok / tot : null
}

function statusFromShare(s, good = 0.85, partial = 0.5) {
  if (s == null) return 'nao_verificavel'
  return s >= good ? 'conforme' : s >= partial ? 'parcial' : 'nao_conforme'
}

// ---------------------------------------------------------------- Formatação
function formatChecks(doc, seg, profile, L) {
  const F = profile.formatacao
  const out = []
  const est = doc.format === 'pdf' ? 'estimada' : 'exata'
  const paras = textParagraphs(seg, doc)
  // Parágrafos fora do padrão; quando são quase todos, o problema é "geral" (vale para o texto inteiro)
  const ocParas = (list, bad, nota) => {
    const hits = list.filter(bad)
    return {
      ocorrencias: hits.map((b) => L.block(b, { modo: 'paragrafo', nota: nota(b) })),
      abrangencia: hits.length >= 4 && hits.length >= list.length * 0.6 ? 'geral' : 'pontual',
    }
  }

  // Papel A4
  if (doc.page) {
    const ok = Math.abs(doc.page.widthCm - 21) < 0.3 && Math.abs(doc.page.heightCm - 29.7) < 0.3
    out.push(check({
      id: 'papel', categoria: 'Formatação', criterio: 'Formato do papel (A4)', peso: 0.5,
      status: ok ? 'conforme' : 'nao_conforme',
      encontrado: `${fmt(doc.page.widthCm, 1)} × ${fmt(doc.page.heightCm, 1)} cm`, esperado: '21 × 29,7 cm (A4)',
      fonte: F.papel.fonte, dica: 'O trabalho deve usar papel tamanho A4.',
      correcao: 'No editor de texto, acesse Layout > Tamanho e selecione A4.',
    }))
  }

  // Margens
  if (doc.margins) {
    const M = F.margens
    const tol = doc.format === 'pdf' ? M.toleranciaCm + 0.15 : 0.05
    const sides = [['superior', M.superior], ['esquerda', M.esquerda], ['inferior', M.inferior], ['direita', M.direita]]
    const bad = sides.filter(([k, v]) => doc.margins[k] != null && Math.abs(doc.margins[k] - v) > tol)
    // No PDF a margem inferior medida só é confiável em páginas cheias: tolera texto "acima" do limite
    const badReal = doc.format === 'pdf' ? bad.filter(([k, v]) => !(k === 'inferior' && doc.margins[k] > v)) : bad
    const ocMargens = (doc.pageMargins || []).map((pm) => {
      const fora = ['esquerda', 'direita'].filter((k) => pm[k] != null && Math.abs(pm[k] - M[k]) > tol)
      if (pm.superior != null && pm.superior < M.superior - tol) fora.push('superior')
      return fora.length ? L.page(pm.page, { nota: `margem ${fora.map((k) => `${k} ${fmt(pm[k], 1)} cm`).join(', ')} (esperado: sup./esq. 3 cm, dir. 2 cm)` }) : null
    }).filter(Boolean)
    out.push(check({
      id: 'margens', categoria: 'Formatação', criterio: 'Margens', peso: 2, confianca: est,
      status: badReal.length === 0 ? 'conforme' : badReal.length <= 1 ? 'parcial' : 'nao_conforme',
      encontrado: `sup. ${fmt(doc.margins.superior, 1)} · esq. ${fmt(doc.margins.esquerda, 1)} · inf. ${doc.margins.inferior == null ? 'não medida' : fmt(doc.margins.inferior, 1)} · dir. ${fmt(doc.margins.direita, 1)} cm`,
      esperado: 'superior e esquerda 3 cm; inferior e direita 2 cm',
      detalhe: [badReal.length ? `Fora do padrão: ${badReal.map(([k]) => k).join(', ')}.` : null, doc.margins.inferior == null ? 'Margem inferior não medida: nenhuma página está preenchida até o fim.' : null].filter(Boolean).join(' ') || null,
      fonte: M.fonte,
      dica: 'Margens de 3 cm (superior/esquerda) deixam espaço para encadernação; 2 cm nas demais.',
      correcao: 'Layout > Margens > Margens personalizadas: Superior 3 cm, Esquerda 3 cm, Inferior 2 cm, Direita 2 cm. Aplicar a todo o documento.',
      ocorrencias: ocMargens,
    }))
  }

  // Fonte
  const bodyFont = share(paras, () => true) != null ? dominant(paras, (b) => b.font) : null
  if (bodyFont) {
    const fam = bodyFont
    const expected = F.fonte.familias
    const eq = FONT_EQUIVALENTS[fam]
    const ok = expected.includes(fam)
    const okEq = !ok && eq && expected.includes(eq)
    const s = share(paras, (b) => expected.includes(b.font) || expected.includes(FONT_EQUIVALENTS[b.font]))
    out.push(check({
      id: 'fonte', categoria: 'Formatação', criterio: 'Tipo de fonte do texto', peso: 1.5,
      status: ok || okEq ? (s >= 0.9 ? 'conforme' : 'parcial') : 'nao_conforme',
      encontrado: okEq ? `${fam} (equivalente métrico de ${eq})` : `${fam} em ${pctTxt(share(paras, (b) => b.font === fam) || 0)} do texto`,
      esperado: `${expected.join(' ou ')} em todo o trabalho`,
      detalhe: okEq ? 'Fonte com as mesmas medidas da exigida (comum em LibreOffice/Google Docs). Aceita, mas vale orientar o aluno.' : null,
      fonte: F.fonte.fonte,
      dica: profile.id === 'artigo' ? 'Nos artigos SENAI-SP usa-se Calibri 12.' : 'Nos trabalhos acadêmicos SENAI-SP usa-se Arial 12, inclusive na capa.',
      correcao: `Selecione todo o texto (Ctrl+A) e escolha a fonte ${expected[0]}. Depois ajuste os estilos "Normal" e "Título" para a mesma fonte.`,
      ...ocParas(paras, (b) => !(expected.includes(b.font) || expected.includes(FONT_EQUIVALENTS[b.font])), (b) => `fonte ${b.font || 'desconhecida'}`),
    }))
    const sz = share(paras, (b) => Math.abs((b.sizePt || 0) - F.fonte.tamanho) <= 0.3)
    out.push(check({
      id: 'tamanho_fonte', categoria: 'Formatação', criterio: 'Tamanho da fonte do texto', peso: 1,
      status: statusFromShare(sz, 0.9, 0.6),
      encontrado: `${fmt(dominant(paras, (b) => b.sizePt), 1)} pt (predominante); ${pctTxt(sz || 0)} do texto em ${F.fonte.tamanho} pt`,
      esperado: `${F.fonte.tamanho} pt (10 pt só em citações longas, notas, legendas e fontes de ilustrações)`,
      fonte: F.fonte.fonte, dica: 'Corpo do texto em tamanho 12.',
      correcao: 'Selecione os parágrafos do texto e defina o tamanho 12.',
      ...ocParas(paras, (b) => Math.abs((b.sizePt || 0) - F.fonte.tamanho) > 0.3, (b) => `tamanho ${fmt(b.sizePt, 1)} pt`),
    }))
  }

  // Elementos em fonte menor (citações longas, legendas, "Fonte:")
  const isQuoteBlock = (b) => (b.leftIndentCm ?? 0) >= 3 && b.align !== 'center' && !RE.caption.test(b.text) && !RE.fonte.test(b.text)
  const small = seg.bodyBlocks.filter((b) => RE.caption.test(b.text) || RE.fonte.test(b.text) || isQuoteBlock(b))
  if (small.length) {
    const s = share(small, (b) => (b.sizePt || 12) <= 10.5)
    out.push(check({
      id: 'fonte_menor', categoria: 'Formatação', criterio: 'Fonte tamanho 10 em legendas, fontes e citações longas', peso: 0.5,
      status: statusFromShare(s, 0.8, 0.4),
      encontrado: `${pctTxt(s || 0)} desses elementos em até 10 pt`, esperado: 'tamanho 10',
      exemplos: small.filter((b) => (b.sizePt || 12) > 10.5).slice(0, 3).map((b) => trimEx(b.text)),
      fonte: 'Manual SENAI-SP, 2.1 e 2.11', dica: 'Legendas, a linha "Fonte:" e citações com mais de 3 linhas usam tamanho 10.',
      correcao: 'Selecione legendas, linhas "Fonte:" e citações longas e defina tamanho 10.',
      ocorrencias: small.filter((b) => (b.sizePt || 12) > 10.5).map((b) => L.block(b, { nota: `tamanho ${fmt(b.sizePt, 1)} pt (esperado 10)` })),
    }))
  }

  // Espaçamento entre linhas
  const spaced = paras.filter((b) => b.lineSpacing != null)
  if (spaced.length) {
    const exp = F.espacamento.entrelinhas
    const s = share(spaced, (b) => Math.abs(b.lineSpacing - exp) <= 0.18)
    const med = dominant(spaced, (b) => Math.round(b.lineSpacing * 10) / 10)
    out.push(check({
      id: 'espacamento', categoria: 'Formatação', criterio: 'Espaçamento entre linhas', peso: 1.5, confianca: est,
      status: statusFromShare(s, 0.85, 0.5),
      encontrado: `${fmt(med, 1)} (predominante); ${pctTxt(s || 0)} dos parágrafos conformes`,
      esperado: exp === 1 ? 'simples (1,0) em todo o artigo' : '1,5 no texto; simples (1,0) em citações longas, notas, legendas e referências',
      fonte: F.espacamento.fonte, dica: exp === 1 ? 'Artigos usam espaçamento simples.' : 'O texto corrido usa entrelinha 1,5.',
      correcao: `Selecione os parágrafos do texto > Parágrafo > Espaçamento entre linhas: ${exp === 1 ? 'Simples' : '1,5 linha'}.`,
      ...ocParas(spaced, (b) => Math.abs(b.lineSpacing - exp) > 0.18, (b) => `entrelinha ${fmt(b.lineSpacing, 1)}`),
    }))
  }

  // Alinhamento justificado
  if (paras.length) {
    const s = share(paras, (b) => b.align === 'justify')
    out.push(check({
      id: 'alinhamento', categoria: 'Formatação', criterio: 'Texto justificado', peso: 1, confianca: est,
      status: statusFromShare(s, 0.85, 0.5),
      encontrado: `${pctTxt(s || 0)} dos parágrafos justificados`, esperado: 'justificado',
      fonte: F.alinhamento.fonte, dica: 'O texto deve ficar alinhado nas duas margens (justificado).',
      correcao: 'Selecione o texto e use Justificar (Ctrl+J).',
      ...ocParas(paras, (b) => b.align !== 'justify', (b) => `alinhamento ${ALIGN_PT[b.align] || b.align}`),
    }))
  }

  // Recuo de parágrafo
  if (paras.length) {
    const exp = F.recuoParagrafo.cm
    const s = share(paras, (b) => Math.abs((b.firstLineIndentCm ?? 0) - exp) <= (doc.format === 'pdf' ? 0.3 : F.recuoParagrafo.toleranciaCm))
    out.push(check({
      id: 'recuo', categoria: 'Formatação', criterio: 'Recuo da primeira linha do parágrafo', peso: 1, confianca: est,
      status: statusFromShare(s, 0.8, 0.45),
      encontrado: `${fmt(dominant(paras, (b) => Math.round((b.firstLineIndentCm ?? 0) * 10) / 10), 2)} cm (predominante); ${pctTxt(s || 0)} conformes`,
      esperado: '1,25 cm',
      fonte: F.recuoParagrafo.fonte, dica: 'Cada parágrafo começa com recuo de 1,25 cm na primeira linha.',
      correcao: 'Parágrafo > Recuo especial: Primeira linha, 1,25 cm (não use espaços ou tabulação).',
      ...ocParas(paras, (b) => Math.abs((b.firstLineIndentCm ?? 0) - exp) > (doc.format === 'pdf' ? 0.3 : F.recuoParagrafo.toleranciaCm), (b) => `recuo ${fmt(b.firstLineIndentCm ?? 0, 2)} cm`),
    }))
  }

  // Paginação
  const pn = doc.pageNumbering
  if (pn) {
    let status = 'nao_conforme'
    let detalhe = pn.observacao
    const ocPag = []
    if (pn.found) {
      const posOk = pn.position === 'superior-direita'
      status = posOk ? 'conforme' : 'parcial'
      if (doc.format === 'pdf') for (const n of pn.pages || []) if (n.position !== 'superior-direita') ocPag.push(L.page(n.page, { nota: `número ${n.value} em ${n.position.replace('-', ' ')} (esperado: canto superior direito)` }))
      if (posOk && doc.format === 'pdf') {
        const introPage = seg.intro?.block?.page
        if (F.paginacao.todasAsPaginas) {
          if ((pn.coverage ?? 0) < 0.9) { status = 'parcial'; detalhe += ' No artigo, todas as páginas devem ser numeradas.' }
        } else if (introPage && pn.firstNumberedPage < introPage) {
          status = 'parcial'; detalhe += ` A numeração aparece antes da Introdução (página ${introPage}).`
          for (const n of pn.pages.filter((x) => x.page < introPage)) ocPag.push(L.page(n.page, { nota: `número ${n.value} exibido antes da Introdução` }))
        } else if (introPage && pn.firstNumberedPage > introPage) {
          status = 'parcial'; detalhe += ' A Introdução deveria já exibir o número da página.'
          ocPag.push(L.page(introPage, { nota: 'a Introdução deve exibir o número da página' }))
        } else if (seg.found.capa && pn.firstValue === pn.firstNumberedPage) {
          status = 'parcial'; detalhe += ` A contagem começa na folha de rosto (a capa não conta): a página física ${pn.firstNumberedPage} deveria exibir ${pn.firstNumberedPage - 1}.`
          ocPag.push(L.page(pn.firstNumberedPage, { nota: `exibe ${pn.firstValue}; deveria exibir ${pn.firstNumberedPage - 1}` }))
        }
      }
      if (posOk && doc.format === 'docx' && !F.paginacao.todasAsPaginas && pn.sections <= 1 && !pn.titlePg) {
        status = 'parcial'
        if (seg.intro?.block) ocPag.push(L.block(seg.intro.block, { modo: 'paragrafo', nota: 'a numeração deve aparecer a partir daqui (Introdução); antes, só é contada' }))
      }
    }
    out.push(check({
      id: 'paginacao', categoria: 'Formatação', criterio: 'Paginação', peso: 1, confianca: doc.format === 'pdf' ? 'estimada' : 'exata',
      status,
      encontrado: pn.found ? `números em ${pn.position.replace('-', ' ')}` : 'sem numeração de páginas',
      esperado: F.paginacao.regra, detalhe,
      fonte: F.paginacao.fonte, dica: F.paginacao.regra,
      correcao: F.paginacao.todasAsPaginas
        ? 'Inserir > Número de página > Início da página (cabeçalho) > Alinhado à direita, em todas as páginas.'
        : 'Insira uma quebra de seção antes da Introdução; na nova seção, desmarque "Vincular ao anterior" no cabeçalho e insira o número de página no canto superior direito, com início pela contagem a partir da folha de rosto.',
      ocorrencias: ocPag,
    }))
  }

  // Número de páginas (artigo)
  if (F.paginas && doc.pageCount) {
    const ok = doc.pageCount >= F.paginas.min && doc.pageCount <= F.paginas.max
    out.push(check({
      id: 'num_paginas', categoria: 'Formatação', criterio: 'Extensão do artigo', peso: 0.5,
      status: ok ? 'conforme' : 'nao_conforme',
      encontrado: `${doc.pageCount} páginas`, esperado: `${F.paginas.min} a ${F.paginas.max} páginas`,
      fonte: F.paginas.fonte, dica: 'Artigos SENAI-SP têm de 10 a 30 páginas.',
      correcao: doc.pageCount < F.paginas.min ? 'Aprofundar o desenvolvimento (método, resultados e discussão).' : 'Sintetizar seções e mover materiais extensos para apêndices.',
    }))
  }
  return out
}

// ---------------------------------------------------------------- Estrutura
function structureChecks(doc, seg, profile, L) {
  const out = []
  const { obrigatorios, recomendados, fonte } = profile.estrutura
  for (const key of [...obrigatorios, ...recomendados]) {
    const mandatory = obrigatorios.includes(key)
    const ok = !!seg.found[key]
    const el = ELEMENTOS[key]
    out.push(check({
      id: `estrutura_${key}`, categoria: 'Estrutura', criterio: `${el.nome}${mandatory ? '' : ' (recomendado)'}`,
      peso: mandatory ? (['introducao', 'conclusao', 'referencias'].includes(key) ? 1.5 : 1) : 0.4,
      status: ok ? 'conforme' : mandatory ? 'nao_conforme' : 'parcial',
      confianca: ['capa', 'folhaRosto', 'folhaAprovacao', 'desenvolvimento'].includes(key) ? 'heuristica' : 'exata',
      encontrado: ok ? 'presente' : 'não encontrado', esperado: mandatory ? 'obrigatório' : 'recomendado',
      fonte, dica: el.dica,
      correcao: `Incluir o elemento "${el.nome}". ${el.dica}`,
    }))
  }

  // Resumo
  if (profile.resumo && seg.resumo) {
    const n = words(seg.resumo.text).length
    const { min, max } = profile.resumo
    const nPar = seg.resumo.paragraphs.length
    out.push(check({
      id: 'resumo_extensao', categoria: 'Estrutura', criterio: 'Extensão do resumo', peso: 1,
      status: n >= min && n <= max ? 'conforme' : n >= min * 0.75 && n <= max * 1.15 ? 'parcial' : 'nao_conforme',
      encontrado: `${n} palavras${nPar > 1 ? ` em ${nPar} parágrafos` : ''}`, esperado: `${min} a ${max} palavras, parágrafo único`,
      fonte: profile.resumo.fonte,
      dica: 'O resumo apresenta objetivo, método, resultados e conclusões em um único parágrafo.',
      correcao: n < min ? `Ampliar o resumo para pelo menos ${min} palavras, cobrindo objetivo, método, resultados e conclusão.` : n > max ? `Reduzir o resumo para no máximo ${max} palavras.` : 'Unir o resumo em um único parágrafo.',
      ocorrencias: seg.resumo.paragraphs.slice(0, 6).map((b, i) => L.block(b, { modo: 'paragrafo', nota: i === 0 ? `resumo com ${n} palavras${nPar > 1 ? ` em ${nPar} parágrafos` : ''} (esperado ${min} a ${max}, parágrafo único)` : 'parte do resumo' })),
    }))
    if (nPar > 1) out[out.length - 1].status = out[out.length - 1].status === 'conforme' ? 'parcial' : out[out.length - 1].status
  }
  // Palavras-chave
  if (profile.palavrasChave && seg.found.palavrasChave) {
    const raw = seg.found.palavrasChave.text.replace(RE.palavrasChave, '$1').trim()
    const terms = raw.split(/[;]/).map((t) => t.trim().replace(/\.$/, '')).filter(Boolean)
    const problems = []
    if (!/^palavras[\s-]*chave\s*:/i.test(seg.found.palavrasChave.text.trim())) problems.push('use "Palavras-chave:" seguido de dois-pontos')
    if (!raw.includes(';') && /,/.test(raw)) problems.push('separe os termos por ponto e vírgula (;), não por vírgula')
    if (!/\.$/.test(raw)) problems.push('finalize com ponto')
    const upperStart = terms.filter((t) => /^[A-ZÀ-Ú][a-zà-ú]/.test(t))
    if (upperStart.length > 1) problems.push('inicie os termos com letra minúscula (exceto nomes próprios)')
    const n = raw.includes(';') ? terms.length : raw.split(/[,;]/).filter((t) => t.trim()).length
    if (n < profile.palavrasChave.min || n > profile.palavrasChave.max) problems.push(`use de ${profile.palavrasChave.min} a ${profile.palavrasChave.max} palavras-chave (encontradas: ${n})`)
    out.push(check({
      id: 'palavras_chave_formato', categoria: 'Estrutura', criterio: 'Formato das palavras-chave', peso: 0.5,
      status: problems.length === 0 ? 'conforme' : problems.length === 1 ? 'parcial' : 'nao_conforme',
      encontrado: trimEx(seg.found.palavrasChave.text), esperado: 'Palavras-chave: termo um; termo dois; termo três.',
      detalhe: problems.length ? `Ajustes: ${problems.join('; ')}.` : null,
      fonte: profile.palavrasChave.fonte, dica: ELEMENTOS.palavrasChave.dica,
      correcao: 'Escrever: "Palavras-chave: termo um; termo dois; termo três." (minúsculas, separadas por ponto e vírgula, ponto final).',
      ocorrencias: problems.length ? [L.block(seg.found.palavrasChave.block || doc.blocks[seg.found.palavrasChave.index], { alvo: seg.found.palavrasChave.text, nota: problems.join('; ') })] : [],
    }))
  }

  // Numeração progressiva das seções
  const numbered = seg.headings.filter((h) => h.numbered)
  if (numbered.length) {
    const badSep = numbered.filter((h) => h.separator && h.separator.trim() !== '')
    out.push(check({
      id: 'secoes_indicativo', categoria: 'Estrutura', criterio: 'Indicativo numérico das seções', peso: 1,
      status: badSep.length === 0 ? 'conforme' : badSep.length <= numbered.length * 0.3 ? 'parcial' : 'nao_conforme',
      encontrado: badSep.length ? `${badSep.length} de ${numbered.length} títulos com ponto, hífen ou outro sinal após o número` : `${numbered.length} títulos numerados corretamente`,
      esperado: '"1 INTRODUÇÃO" — número, um espaço e o título, sem ponto ou hífen',
      exemplos: badSep.slice(0, 3).map((h) => h.block.text),
      ocorrencias: badSep.map((h) => L.block(h.block, { alvo: h.block.text, nota: 'retire o sinal após o número' })),
      fonte: 'Manual SENAI-SP, 2.4 Numeração progressiva (NBR 6024)',
      dica: 'Não se usa ponto, hífen ou travessão entre o número da seção e o título.',
      correcao: 'Remova o ponto/hífen após o número: "1. Introdução" → "1 INTRODUÇÃO".',
    }))
    const deep = numbered.filter((h) => h.level > 5)
    // sequência das seções primárias
    const prim = numbered.filter((h) => h.level === 1).map((h) => Number(h.number))
    const seqOk = prim.every((n, i) => n === i + 1)
    out.push(check({
      id: 'secoes_sequencia', categoria: 'Estrutura', criterio: 'Sequência da numeração', peso: 0.5,
      status: seqOk && !deep.length ? 'conforme' : 'parcial',
      encontrado: `seções primárias: ${prim.join(', ') || '—'}${deep.length ? `; ${deep.length} além da quinária` : ''}`,
      esperado: 'números inteiros a partir de 1, até a seção quinária (1.1.1.1.1)',
      fonte: 'Manual SENAI-SP, 2.4', dica: 'As seções são numeradas em sequência, começando em 1.',
      correcao: 'Use a numeração automática de títulos do editor para manter a sequência.',
      ocorrencias: [
        ...numbered.filter((h) => h.level === 1).map((h, i) => (Number(h.number) !== i + 1 ? L.block(h.block, { alvo: h.block.text, nota: `esperado o número ${i + 1}` }) : null)),
        ...deep.map((h) => L.block(h.block, { alvo: h.block.text, nota: 'além da seção quinária' })),
      ].filter(Boolean),
    }))
    // Destaque tipográfico das seções
    const hasStyleInfo = numbered.some((h) => h.block.bold != null)
    const issues = []
    const issueOcc = []
    for (const h of numbered) {
      const t = h.title
      let why = null
      if (h.level === 1 && !isUpper(t)) why = 'primária: todas maiúsculas'
      else if (h.level === 1 && hasStyleInfo && !h.block.bold) why = 'primária: negrito'
      else if (h.level === 2 && isUpper(t) && t.length > 4) why = 'secundária: só a inicial maiúscula'
      else if (h.level === 2 && hasStyleInfo && !h.block.bold) why = 'secundária: negrito'
      else if (h.level === 3 && hasStyleInfo && !(h.block.bold && h.block.italic)) why = 'terciária: negrito e itálico'
      else if (h.level === 4 && hasStyleInfo && !h.block.italic) why = 'quaternária: itálico'
      if (why) { issues.push(`"${h.block.text}" (${why})`); issueOcc.push(L.block(h.block, { alvo: h.block.text, nota: why })) }
    }
    out.push(check({
      id: 'secoes_destaque', categoria: 'Estrutura', criterio: 'Destaque tipográfico dos títulos', peso: 1,
      status: issues.length === 0 ? 'conforme' : issues.length <= Math.max(1, numbered.length * 0.25) ? 'parcial' : 'nao_conforme',
      encontrado: issues.length ? `${issues.length} título(s) fora do padrão` : 'títulos com destaque correto',
      esperado: '1 PRIMÁRIA (maiúsculas, negrito) · 1.1 Secundária (negrito) · 1.1.1 Terciária (negrito e itálico) · 1.1.1.1 Quaternária (itálico) · 1.1.1.1.1 Quinária (sublinhado)',
      exemplos: issues.slice(0, 4),
      ocorrencias: issueOcc,
      fonte: 'Manual SENAI-SP, 2.4 e Apêndice A', dica: 'Cada nível de seção tem um destaque próprio, igual no sumário e no texto.',
      correcao: 'Configure os estilos Título 1 a Título 5 com os destaques do Manual e aplique-os aos títulos.',
    }))
    // Seções sem texto
    const empty = []
    for (let i = 0; i < seg.headings.length - 1; i++) {
      const h = seg.headings[i], nx = seg.headings[i + 1]
      if (h.numbered && nx.index === h.index + 1) empty.push(h)
    }
    if (empty.length) out.push(check({
      id: 'secoes_texto', categoria: 'Estrutura', criterio: 'Toda seção tem texto próprio', peso: 0.5,
      status: 'parcial', encontrado: `${empty.length} seção(ões) seguidas diretamente de outro título`,
      esperado: 'um texto introdutório após cada título', exemplos: empty.slice(0, 3).map((h) => h.block.text),
      ocorrencias: empty.map((h) => L.block(h.block, { alvo: h.block.text, nota: 'título seguido diretamente de outro título' })),
      fonte: 'Manual SENAI-SP, 2.4 e)', dica: 'Mesmo seções que têm subseções precisam de um texto próprio.',
      correcao: 'Escreva ao menos um parágrafo de abertura antes da primeira subseção.',
    }))
  }

  // Títulos sem indicativo numérico (alinhamento)
  const unnum = seg.headings.filter((h) => !h.numbered && RE.semIndicativo.test(h.block.text.trim()))
  const alignKnown = unnum.filter((h) => h.block.align)
  if (alignKnown.length) {
    const exp = profile.formatacao.titulosSemIndicativo.alinhamento === 'centralizado' ? 'center' : 'left'
    const bad = alignKnown.filter((h) => h.block.align !== exp)
    out.push(check({
      id: 'titulos_sem_indicativo', categoria: 'Estrutura', criterio: 'Títulos sem número (Resumo, Sumário, Referências...)', peso: 0.5,
      confianca: doc.format === 'pdf' ? 'estimada' : 'exata',
      status: bad.length === 0 ? 'conforme' : 'parcial',
      encontrado: bad.length ? `${bad.length} de ${alignKnown.length} fora do alinhamento` : 'alinhamento correto',
      esperado: exp === 'center' ? 'centralizados, com a formatação das seções primárias' : 'alinhados à esquerda, com a formatação das seções primárias',
      exemplos: bad.slice(0, 3).map((h) => h.block.text),
      ocorrencias: bad.map((h) => L.block(h.block, { alvo: h.block.text, nota: `alinhamento ${ALIGN_PT[h.block.align] || h.block.align}` })),
      fonte: profile.formatacao.titulosSemIndicativo.fonte,
      dica: 'Títulos como RESUMO, SUMÁRIO e REFERÊNCIAS não recebem número.',
      correcao: exp === 'center' ? 'Centralize esses títulos (Ctrl+E), em maiúsculas e negrito.' : 'Alinhe esses títulos à esquerda, em maiúsculas e negrito.',
    }))
  }

  // Título da lista de referências
  if (seg.refsHeading && !/^REFER[ÊE]NCIAS$/.test(seg.refsHeading.block.text.trim())) {
    out.push(check({
      id: 'titulo_referencias', categoria: 'Estrutura', criterio: 'Título da lista de referências', peso: 0.3,
      status: 'parcial', encontrado: `"${seg.refsHeading.block.text.trim()}"`, esperado: '"REFERÊNCIAS" (maiúsculas, negrito, sem número)',
      fonte: 'Manual SENAI-SP, 4 Referências', dica: 'O título da lista é apenas REFERÊNCIAS, com a formatação das seções primárias.',
      correcao: 'Troque o título por "REFERÊNCIAS", em maiúsculas e negrito.',
      ocorrencias: [L.block(seg.refsHeading.block, { alvo: seg.refsHeading.block.text })],
    }))
  }

  // Ilustrações
  const caps = seg.bodyBlocks.filter((b) => RE.caption.test(b.text))
  if (caps.length) {
    const bad = []
    const capOcc = []
    let missingSource = 0
    for (const c of caps) {
      const m = c.text.match(RE.caption)
      const why = []
      if (!/[–—-]/.test(m[3] || '')) { bad.push(c.text); why.push('use travessão: "Figura 1 – Título"') }
      const idx = seg.bodyBlocks.indexOf(c)
      const next = seg.bodyBlocks.slice(idx + 1, idx + 5)
      if (!next.some((b) => RE.fonte.test(b.text))) { missingSource++; why.push('falta a linha "Fonte:" abaixo da ilustração') }
      if (why.length) capOcc.push(L.block(c, { alvo: c.text, nota: why.join('; ') }))
    }
    out.push(check({
      id: 'ilustracoes', categoria: 'Apresentação', criterio: 'Identificação de ilustrações e tabelas', peso: 0.75,
      status: bad.length === 0 && missingSource === 0 ? 'conforme' : bad.length + missingSource <= caps.length * 0.5 ? 'parcial' : 'nao_conforme',
      encontrado: `${caps.length} ilustração(ões); ${bad.length} sem travessão no título; ${missingSource} sem "Fonte:" logo abaixo`,
      esperado: 'Acima: "Figura 1 – Título". Abaixo: "Fonte: Autor (ano)." (obrigatória, mesmo se for do próprio autor)',
      exemplos: bad.slice(0, 3),
      ocorrencias: capOcc,
      fonte: 'Manual SENAI-SP, 2.11 Ilustrações', dica: 'Toda figura, quadro ou tabela tem título acima e fonte abaixo.',
      correcao: 'Use "Figura N – Título" acima da ilustração e "Fonte: Elaborado pelo autor (ano)." abaixo, em tamanho 10.',
    }))
  }

  // Siglas
  const body = seg.bodyText
  if (body) {
    const citedAuthors = new Set()
    for (const m of body.matchAll(/\(([^()]*?\d{4}[^()]*?)\)/g)) for (const w of m[1].match(/[A-ZÀ-Ú]{2,}/g) || []) citedAuthors.add(w)
    const seen = new Map()
    const ignore = /^(I{1,3}|IV|V|VI{0,3}|IX|X|XX?I{0,3}|OK|ABNT|NBR|ISO|PDF|URL|HTTP|HTTPS|WWW|DOI|P|PT|CM|MM|KG)$/
    for (const m of body.matchAll(/\b[A-Z][A-Z0-9]{1,7}\b/g)) {
      const s = m[0]
      if (ignore.test(s) || citedAuthors.has(s) || /\d/.test(s.slice(0, 1))) continue
      if (!seen.has(s)) {
        const before = body.slice(Math.max(0, m.index - 1), m.index)
        const after = body.slice(m.index + s.length, m.index + s.length + 1)
        seen.set(s, { defined: before === '(' && after === ')', ctx: body.slice(Math.max(0, m.index - 50), m.index + s.length + 20), index: m.index })
      }
    }
    const all = [...seen.entries()]
    const undef = all.filter(([, v]) => !v.defined)
    if (all.length) out.push(check({
      id: 'siglas', categoria: 'Apresentação', criterio: 'Siglas apresentadas por extenso na primeira vez', peso: 0.5, confianca: 'heuristica',
      status: undef.length === 0 ? 'conforme' : undef.length <= Math.max(1, all.length * 0.3) ? 'parcial' : 'nao_conforme',
      encontrado: `${all.length} sigla(s); ${undef.length} sem nome por extenso na primeira ocorrência`,
      esperado: 'Serviço Nacional de Aprendizagem Industrial (SENAI)',
      exemplos: undef.slice(0, 4).map(([s, v]) => `${s}: “…${v.ctx.trim()}…”`),
      ocorrencias: undef.map(([s, v]) => L.body(v.index, s.length, { trecho: `…${v.ctx.replace(/\s+/g, ' ').trim()}…`, nota: `sigla ${s} sem o nome por extenso na 1ª ocorrência` })),
      fonte: 'Manual SENAI-SP, 2.9 Siglas', dica: 'Na primeira menção, escreva o nome completo e a sigla entre parênteses.',
      correcao: 'Na primeira ocorrência, escreva o nome por extenso seguido da sigla entre parênteses; depois use só a sigla.',
    }))
  }

  // Alíneas
  const alineas = seg.bodyBlocks.filter((b) => /^[a-z]\)\s/.test(b.text))
  if (alineas.length >= 2) {
    const bad = []
    const alOcc = []
    let group = []
    const flush = () => {
      group.forEach((b, i) => {
        const last = i === group.length - 1
        const t = b.text.trim()
        let why = null
        if (!/^[a-z]\)\s+[a-zà-ú]/.test(t)) why = 'comece com minúscula'
        else if (!last && !/[;:]$/.test(t)) why = 'termine com ponto e vírgula'
        else if (last && !/[.:]$/.test(t)) why = 'a última termina com ponto'
        if (why) { bad.push(`${trimEx(t)} (${why})`); alOcc.push(L.block(b, { alvo: t, nota: why })) }
      })
      group = []
    }
    seg.bodyBlocks.forEach((b) => { if (/^[a-z]\)\s/.test(b.text)) group.push(b); else if (group.length) flush() })
    flush()
    out.push(check({
      id: 'alineas', categoria: 'Apresentação', criterio: 'Alíneas', peso: 0.4,
      status: bad.length === 0 ? 'conforme' : 'parcial',
      encontrado: `${alineas.length} alínea(s); ${bad.length} fora do padrão`, esperado: 'a) texto em minúscula; ... última alínea com ponto final.',
      exemplos: bad.slice(0, 3), ocorrencias: alOcc, fonte: 'Manual SENAI-SP, 2.4.1 Alínea',
      dica: 'Alíneas: letra minúscula com parêntese, texto em minúscula, ponto e vírgula, e ponto final na última.',
      correcao: 'Ajuste cada alínea: inicie com minúscula, termine com ";" e a última com ".".',
    }))
  }
  return out
}

// ---------------------------------------------------------------- Citações
const PAREN_CIT = /\(([^()]{2,220}?),\s*((?:1[5-9]|20)\d{2}[a-z]?|s\.\s?d\.|\[\d{4}\??\])((?:\s*apud[^()]*?)?(?:,\s*(?:p|v|f|cap)\.[^()]*)?)\)/g
const NARR_CIT = /\b([A-ZÀ-Ú][\p{L}'’-]+(?:\s(?:e|&)\s[A-ZÀ-Ú][\p{L}'’-]+)?(?:\set al\.)?)\s\(((?:1[5-9]|20)\d{2}[a-z]?)(?:,\s*p\.\s*[\d\-–]+)?\)/gu

export function extractCitations(text) {
  const cits = []
  for (const m of text.matchAll(PAREN_CIT)) {
    const authorsPart = m[1].replace(/\bapud\b.*/i, '').trim()
    if (/^(p|v|f)\.\s/.test(authorsPart) || /^\d/.test(authorsPart)) continue
    const surnames = authorsPart.split(/;|\bapud\b/).map((s) => s.replace(/\bet al\.?/i, '').trim()).filter(Boolean)
    const letters = authorsPart.replace(/\bet al\.?|\bapud\b/gi, '').replace(/[^\p{L}]/gu, '')
    cits.push({ tipo: 'parentese', texto: m[0], autores: surnames, ano: m[2], temPagina: /p\.\s*\d/.test(m[3] || ''), maiusculas: letters === letters.toUpperCase(), index: m.index })
  }
  for (const m of text.matchAll(NARR_CIT)) {
    const name = m[1]
    if (/^(Figura|Tabela|Quadro|Gráfico|Lei|Art|Decreto|Em|No|Na|De|Do|Da)$/i.test(name.split(' ')[0])) continue
    cits.push({ tipo: 'narrativa', texto: m[0], autores: [name.replace(/\set al\./, '')], ano: m[2], temPagina: /p\.\s*\d/.test(m[0]), maiusculas: isUpper(name), index: m.index })
  }
  return cits.sort((a, b) => a.index - b.index)
}

function citationChecks(doc, seg, L) {
  const out = []
  const text = seg.bodyText || ''
  const cits = extractCitations(text)
  const nWords = words(text).length
  out.push(check({
    id: 'citacoes_presenca', categoria: 'Citações', criterio: 'Uso de citações', peso: 1,
    status: cits.length === 0 ? 'nao_conforme' : cits.length < Math.max(2, nWords / 1500) ? 'parcial' : 'conforme',
    encontrado: `${cits.length} chamada(s) de citação no texto`, esperado: 'ideias de outros autores sempre acompanhadas de autor e ano',
    fonte: 'Manual SENAI-SP, 3 Citações (NBR 10520)',
    dica: 'Toda informação retirada de outra fonte precisa indicar autor e ano.',
    correcao: 'Indique a fonte de cada ideia retirada de outro autor: "Segundo Silva (2018), ..." ou "... (SILVA, 2018)."',
  }))
  if (!cits.length) return { checks: out, cits }

  const paren = cits.filter((c) => c.tipo === 'parentese')
  const badParen = paren.filter((c) => !c.maiusculas)
  if (paren.length) out.push(check({
    id: 'citacoes_maiusculas', categoria: 'Citações', criterio: 'Autoria entre parênteses em maiúsculas', peso: 0.75,
    status: badParen.length === 0 ? 'conforme' : badParen.length <= paren.length * 0.3 ? 'parcial' : 'nao_conforme',
    encontrado: `${badParen.length} de ${paren.length} chamadas entre parênteses em minúsculas`, esperado: '(SILVA, 2018, p. 20)',
    exemplos: badParen.slice(0, 3).map((c) => c.texto),
    ocorrencias: badParen.map((c) => L.body(c.index, c.texto.length, { nota: 'sobrenome em MAIÚSCULAS dentro dos parênteses' })),
    fonte: 'Manual SENAI-SP, 3 Citações e Apêndice A',
    dica: 'Quando o autor aparece no fim da frase, dentro dos parênteses, o sobrenome vai em MAIÚSCULAS. Obs.: a NBR 10520:2023 passou a aceitar também maiúsculas e minúsculas; ajuste conforme a orientação do curso.',
    correcao: 'Escreva o sobrenome em maiúsculas dentro dos parênteses: (Silva, 2018) → (SILVA, 2018).',
  }))
  const narr = cits.filter((c) => c.tipo === 'narrativa')
  const badNarr = narr.filter((c) => c.maiusculas)
  if (badNarr.length) out.push(check({
    id: 'citacoes_narrativas', categoria: 'Citações', criterio: 'Autoria no início da frase', peso: 0.5,
    status: 'parcial', encontrado: `${badNarr.length} chamada(s) em maiúsculas fora dos parênteses`, esperado: 'Segundo Silva (2018), ...',
    exemplos: badNarr.slice(0, 3).map((c) => c.texto), fonte: 'Manual SENAI-SP, 3 Citações',
    ocorrencias: badNarr.map((c) => L.body(c.index, c.texto.length, { nota: 'fora dos parênteses, só a inicial maiúscula' })),
    dica: 'Fora dos parênteses, o sobrenome usa só a inicial maiúscula.', correcao: 'SILVA (2018) afirma → Silva (2018) afirma.',
  }))

  // Citações diretas curtas: aspas + página
  const quotes = [...text.matchAll(/[“"]([^”"]{25,600})[”"]/g)]
  if (quotes.length) {
    const noPage = []
    for (const q of quotes) {
      const around = text.slice(Math.max(0, q.index - 160), q.index + q[0].length + 90)
      if (!/p\.\s*\d/.test(around)) noPage.push(q)
    }
    out.push(check({
      id: 'citacoes_diretas', categoria: 'Citações', criterio: 'Citações diretas com indicação de página', peso: 1,
      status: noPage.length === 0 ? 'conforme' : noPage.length <= quotes.length * 0.34 ? 'parcial' : 'nao_conforme',
      encontrado: `${quotes.length} citação(ões) entre aspas; ${noPage.length} sem página`, esperado: '“trecho copiado” (AUTOR, ano, p. X)',
      exemplos: noPage.slice(0, 3).map((q) => trimEx(q[0])), fonte: 'Manual SENAI-SP, 3.1 Citações diretas',
      ocorrencias: noPage.map((q) => L.body(q.index, q[0].length, { nota: 'citação direta sem a página (p. X)' })),
      dica: 'Ao copiar as palavras exatas de um autor, use aspas e informe autor, ano e página.',
      correcao: 'Acrescente a página após o ano: (ROSÁRIO, 2005, p. 8).',
    }))
  }
  // Citações longas: recuo de 4 cm
  const longQuoted = seg.bodyBlocks.filter((b) => /^[“"]/.test(b.text) && b.text.length > 300)
  const indented = seg.bodyBlocks.filter((b) => (b.leftIndentCm ?? 0) >= 3 && b.align !== 'center' && !RE.caption.test(b.text) && !RE.fonte.test(b.text))
  if (longQuoted.length || indented.length) {
    const badIndent = indented.filter((b) => Math.abs(b.leftIndentCm - 4) > 0.4 || (b.sizePt ?? 10) > 10.5)
    out.push(check({
      id: 'citacoes_longas', categoria: 'Citações', criterio: 'Citações com mais de 3 linhas', peso: 0.75, confianca: 'estimada',
      status: longQuoted.length === 0 && badIndent.length === 0 ? 'conforme' : 'parcial',
      encontrado: `${indented.length} bloco(s) recuado(s); ${longQuoted.length} citação(ões) longa(s) entre aspas no corpo do texto`,
      esperado: 'recuo de 4 cm, fonte 10, espaço simples, sem aspas',
      exemplos: [...longQuoted, ...badIndent].slice(0, 2).map((b) => trimEx(b.text)),
      ocorrencias: [
        ...longQuoted.map((b) => L.block(b, { modo: 'paragrafo', nota: 'citação longa entre aspas no corpo do texto: recuo 4 cm, fonte 10, sem aspas' })),
        ...badIndent.map((b) => L.block(b, { modo: 'paragrafo', nota: `recuo ${fmt(b.leftIndentCm, 1)} cm, fonte ${fmt(b.sizePt, 1)} pt (esperado 4 cm e 10 pt)` })),
      ],
      fonte: 'Manual SENAI-SP, 3.1 Citações diretas',
      dica: 'Citações longas ficam destacadas do texto: recuo de 4 cm, letra 10 e sem aspas.',
      correcao: 'Selecione a citação > Parágrafo > Recuo à esquerda 4 cm, espaçamento simples, fonte 10, remova as aspas.',
    }))
  }

  // Cruzamento citação x referências
  if (seg.references.length) {
    const refKeys = seg.references.map((r) => stripAccents(r.text.toUpperCase()))
    const missing = new Map()
    const missingOcc = []
    for (const c of cits) {
      for (const a of c.autores) {
        const key = stripAccents(a.split(/\s+/)[0].toUpperCase()).replace(/[^A-Z-]/g, '')
        if (key.length < 2) continue
        if (!refKeys.some((r) => r.startsWith(key) || r.includes(key + ',') || r.includes(key + ' '))) { if (!missing.has(key)) missing.set(key, c.texto); missingOcc.push(L.body(c.index, c.texto.length, { nota: `${key} não aparece nas Referências` })) }
      }
    }
    out.push(check({
      id: 'citacoes_referencias', categoria: 'Citações', criterio: 'Toda citação aparece nas Referências', peso: 1.5,
      status: missing.size === 0 ? 'conforme' : missing.size <= 2 ? 'parcial' : 'nao_conforme',
      encontrado: missing.size ? `${missing.size} autor(es) citado(s) sem referência correspondente` : 'todas as citações têm referência',
      esperado: 'cada autor citado no texto listado nas Referências',
      exemplos: [...missing.entries()].slice(0, 4).map(([k, t]) => `${k} — ${t}`),
      ocorrencias: missingOcc,
      fonte: 'Manual SENAI-SP, 3.5 Indicação da citação no texto',
      dica: 'Todas as citações devem ter a obra correspondente na lista de Referências.',
      correcao: 'Inclua nas Referências as obras dos autores apontados, ou corrija a grafia do sobrenome na citação.',
    }))
  }
  return { checks: out, cits }
}

// ---------------------------------------------------------------- Referências
function referenceChecks(doc, seg, L) {
  const out = []
  const refs = seg.references.filter((r) => r.text.length > 15)
  if (!refs.length) return out
  const numeric = refs.filter((r) => /^\[?\d+[\].]/.test(r.text)).length > refs.length / 2
  const refOcc = (r, nota) => L.block(r, { alvo: r.text, nota })

  // Ordem alfabética
  if (!numeric) {
    const keys = refs.map((r) => stripAccents(r.text.toUpperCase()).replace(/[^A-Z0-9 ,]/g, ''))
    let inversions = []
    for (let i = 1; i < keys.length; i++) if (keys[i].localeCompare(keys[i - 1]) < 0) inversions.push(refs[i])
    out.push(check({
      id: 'ref_ordem', categoria: 'Referências', criterio: 'Ordem alfabética', peso: 1,
      status: inversions.length === 0 ? 'conforme' : inversions.length <= 1 ? 'parcial' : 'nao_conforme',
      encontrado: inversions.length ? `${inversions.length} referência(s) fora de ordem` : `${refs.length} referências em ordem alfabética`,
      esperado: 'ordem alfabética pelo sobrenome do autor (ou título)',
      exemplos: inversions.slice(0, 3).map((r) => trimEx(r.text)), fonte: 'Manual SENAI-SP, 4 Referências',
      ocorrencias: inversions.map((r) => refOcc(r, 'fora da ordem alfabética')),
      dica: 'A lista de referências segue a ordem alfabética.', correcao: 'Ordene as referências: selecione a lista > Página Inicial > Classificar (A→Z).',
    }))
  }
  // Entrada (SOBRENOME, Nome.)
  const badEntry = refs.filter((r) => {
    const t = r.text.replace(/^\[?\d+[\].]\s*/, '')
    const first = t.split(/[,.]/)[0]
    return !isUpper(first)
  })
  out.push(check({
    id: 'ref_autoria', categoria: 'Referências', criterio: 'Entrada da referência (SOBRENOME, Nome)', peso: 1,
    status: badEntry.length === 0 ? 'conforme' : badEntry.length <= refs.length * 0.3 ? 'parcial' : 'nao_conforme',
    encontrado: `${badEntry.length} de ${refs.length} sem o elemento de entrada em maiúsculas`, esperado: 'LUCK, Heloisa. Título. Edição. Local: Editora, ano.',
    exemplos: badEntry.slice(0, 3).map((r) => trimEx(r.text)), fonte: 'Manual SENAI-SP, 4.1 e 4.8 (NBR 6023)',
    ocorrencias: badEntry.map((r) => refOcc(r, 'comece pelo SOBRENOME em maiúsculas')),
    dica: 'Cada referência começa pelo SOBRENOME em maiúsculas, seguido do nome; sem autor, pela primeira palavra do título em maiúsculas.',
    correcao: 'Ex.: "Heloisa Luck, Liderança..." → "LUCK, Heloisa. Liderança em gestão escolar. 4. ed. Petrópolis: Vozes, 2010."',
  }))
  // Ano
  const noYear = refs.filter((r) => !/\b(1[5-9]|20)\d{2}\b|\[s\.\s?d\.\]|\[\d{3}-\]/.test(r.text))
  out.push(check({
    id: 'ref_data', categoria: 'Referências', criterio: 'Data de publicação', peso: 0.75,
    status: noYear.length === 0 ? 'conforme' : 'nao_conforme',
    encontrado: noYear.length ? `${noYear.length} referência(s) sem data` : 'todas com data', esperado: 'ano de publicação em todas as referências',
    exemplos: noYear.slice(0, 3).map((r) => trimEx(r.text)), fonte: 'Manual SENAI-SP, 4.12 Data',
    ocorrencias: noYear.map((r) => refOcc(r, 'sem ano de publicação')),
    dica: 'A data é elemento essencial; se não houver, use uma data aproximada entre colchetes.', correcao: 'Inclua o ano. Sem data identificável: [2020?] ou [s. d.] conforme a NBR 6023.',
  }))
  // Online
  const online = refs.filter((r) => /https?:\/\/|www\.|dispon[ií]vel em/i.test(r.text))
  if (online.length) {
    const bad = online.filter((r) => !/dispon[ií]vel em\s*:/i.test(r.text) || !/acesso em\s*:\s*\d{1,2}\s+\p{L}{3,4}\.?\s+\d{4}/iu.test(r.text))
    out.push(check({
      id: 'ref_online', categoria: 'Referências', criterio: 'Documentos on-line', peso: 1,
      status: bad.length === 0 ? 'conforme' : bad.length <= online.length * 0.3 ? 'parcial' : 'nao_conforme',
      encontrado: `${online.length} referência(s) on-line; ${bad.length} sem "Disponível em:" e/ou "Acesso em: dia mês. ano"`,
      esperado: 'Disponível em: https://... . Acesso em: 11 ago. 2022.',
      exemplos: bad.slice(0, 3).map((r) => trimEx(r.text)), fonte: 'Manual SENAI-SP, 4 e 4.5',
      ocorrencias: bad.map((r) => refOcc(r, 'falta "Disponível em:" e/ou "Acesso em: dia mês. ano"')),
      dica: 'Fontes da internet precisam do endereço eletrônico e da data de acesso.', correcao: 'Acrescente ao final: "Disponível em: <endereço>. Acesso em: 16 mar. 2022."',
    }))
    const onlyUrl = refs.filter((r) => /^\s*(https?:\/\/|www\.)/i.test(r.text))
    if (onlyUrl.length) out[out.length - 1].status = 'nao_conforme'
  }
  // Separação entre referências (blocos longos com vários anos = possivelmente coladas)
  const merged = refs.filter((r) => (r.text.match(/\b(19|20)\d{2}\.\s+[A-ZÀ-Ú]{2,}/g) || []).length >= 1 && r.text.length > 350)
  if (merged.length) out.push(check({
    id: 'ref_separacao', categoria: 'Referências', criterio: 'Referências separadas entre si', peso: 0.5, confianca: 'heuristica',
    status: 'parcial', encontrado: `${merged.length} bloco(s) que parecem conter mais de uma referência`, esperado: 'uma referência por parágrafo, separadas por uma linha em branco (espaço simples)',
    exemplos: merged.slice(0, 2).map((r) => trimEx(r.text)), fonte: 'Manual SENAI-SP, 2.3 e 4',
    ocorrencias: merged.map((r) => refOcc(r, 'parece conter mais de uma referência')),
    dica: 'As referências ficam separadas entre si por uma linha em branco.', correcao: 'Separe cada referência em seu próprio parágrafo e deixe uma linha em branco entre elas.',
  }))
  // Alinhamento/espaçamento das referências
  const known = refs.filter((r) => r.align)
  if (known.length) {
    const why = (r) => [r.align === 'justify' || r.align === 'center' ? ALIGN_PT[r.align] : null, (r.firstLineIndentCm ?? 0) > 0.3 ? `recuo ${fmt(r.firstLineIndentCm, 2)} cm` : null, r.lineSpacing != null && r.lineSpacing > 1.25 ? `entrelinha ${fmt(r.lineSpacing, 1)}` : null].filter(Boolean)
    const bad = known.filter((r) => why(r).length)
    out.push(check({
      id: 'ref_formatacao', categoria: 'Referências', criterio: 'Formatação da lista de referências', peso: 0.5, confianca: doc.format === 'pdf' ? 'estimada' : 'exata',
      status: bad.length === 0 ? 'conforme' : bad.length <= known.length * 0.3 ? 'parcial' : 'nao_conforme',
      encontrado: bad.length ? `${bad.length} de ${known.length} justificadas, com recuo ou espaço maior que simples` : 'alinhadas à esquerda, espaço simples',
      esperado: 'alinhadas somente à esquerda, espaço simples, sem recuo',
      fonte: 'Manual SENAI-SP, 4 Referências', dica: 'Referências: alinhadas à esquerda (não justificadas), espaço simples, sem recuo.',
      correcao: 'Selecione as referências > Alinhar à esquerda, espaçamento simples, recuo 0.',
      ocorrencias: bad.map((r) => L.block(r, { modo: 'paragrafo', nota: why(r).join(', ') })),
      abrangencia: bad.length >= 4 && bad.length >= known.length * 0.6 ? 'geral' : 'pontual',
    }))
  }
  return out
}

function dominant(items, key) {
  const acc = new Map()
  for (const it of items) { const k = key(it); acc.set(k, (acc.get(k) || 0) + (it.chars || it.text.length)) }
  let best = null, n = -1
  for (const [k, v] of acc) if (v > n && k != null) { best = k; n = v }
  return best
}
const trimEx = (s) => (s.length > 160 ? s.slice(0, 157) + '…' : s)

export function runConformity(doc, seg, profile, L = createLocator(doc, seg)) {
  const cit = citationChecks(doc, seg, L)
  const checks = [
    ...formatChecks(doc, seg, profile, L),
    ...structureChecks(doc, seg, profile, L),
    ...cit.checks,
    ...referenceChecks(doc, seg, L),
  ]
  for (const c of checks) {
    c.ocorrencias = (c.ocorrencias || []).filter(Boolean)
    c.paginas = pagesOf(c.ocorrencias)
    if (c.ocorrencias.length > 120) { c.ocorrenciasOmitidas = c.ocorrencias.length - 120; c.ocorrencias = c.ocorrencias.slice(0, 120) }
  }
  const scoreOf = (list) => {
    const v = list.filter((c) => c.status in STATUS_VALUE)
    const w = v.reduce((s, c) => s + c.peso, 0)
    return w ? Math.round((v.reduce((s, c) => s + c.peso * STATUS_VALUE[c.status], 0) / w) * 100) : null
  }
  const categorias = ['Formatação', 'Estrutura', 'Citações', 'Referências', 'Apresentação']
    .map((nome) => {
      const list = checks.filter((c) => c.categoria === nome)
      return { nome, pontuacao: scoreOf(list), total: list.length, conformes: list.filter((c) => c.status === 'conforme').length }
    })
    .filter((c) => c.total)
  return {
    pontuacao: scoreOf(checks),
    categorias,
    checks,
    totais: {
      conforme: checks.filter((c) => c.status === 'conforme').length,
      parcial: checks.filter((c) => c.status === 'parcial').length,
      nao_conforme: checks.filter((c) => c.status === 'nao_conforme').length,
      nao_verificavel: checks.filter((c) => c.status === 'nao_verificavel').length,
    },
    citacoes: cit.cits.length,
  }
}
