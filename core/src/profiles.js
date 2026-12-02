/**
 * Perfis de verificação derivados do "Manual de normalização de trabalhos
 * acadêmicos – Ensino Superior SENAI-SP" (março/2023), que por sua vez se
 * baseia nas normas ABNT NBR 14724, 6022, 6023, 6024, 6027, 6028 e 10520.
 *
 * Cada regra traz a seção do Manual de onde foi extraída (campo `fonte`), para
 * que o professor possa conferir e para facilitar ajustes por curso/unidade
 * (o próprio Manual admite "convenções de acordo com as especificidades de
 * cada curso e/ou unidade SENAI").
 */

const FORMATACAO_MONOGRAFIA = {
  papel: { larguraCm: 21, alturaCm: 29.7, fonte: 'Manual SENAI-SP, 2.1 Formato' },
  fonte: {
    familias: ['Arial'],
    tamanho: 12,
    tamanhoMenor: 10,
    fonte: 'Manual SENAI-SP, 2.1 Formato',
  },
  margens: {
    superior: 3, esquerda: 3, inferior: 2, direita: 2,
    toleranciaCm: 0.3,
    fonte: 'Manual SENAI-SP, 2.2 Margem',
  },
  alinhamento: { valor: 'justificado', fonte: 'Manual SENAI-SP, 2.2 Margem' },
  espacamento: { entrelinhas: 1.5, fonte: 'Manual SENAI-SP, 2.3 Espaçamento' },
  recuoParagrafo: { cm: 1.25, toleranciaCm: 0.2, fonte: 'Manual SENAI-SP, 2.3 Espaçamento' },
  paginacao: {
    posicao: 'superior-direita',
    regra: 'Conta-se a partir da folha de rosto; o número aparece do primeiro elemento textual (Introdução) em diante, no canto superior direito.',
    todasAsPaginas: false,
    fonte: 'Manual SENAI-SP, 2.8 Paginação',
  },
  titulosSemIndicativo: { alinhamento: 'centralizado', fonte: 'Manual SENAI-SP, 2.5' },
}

const FORMATACAO_ARTIGO = {
  ...FORMATACAO_MONOGRAFIA,
  fonte: { familias: ['Calibri'], tamanho: 12, tamanhoMenor: 10, fonte: 'Manual SENAI-SP, 6.4 Formato' },
  espacamento: { entrelinhas: 1.0, fonte: 'Manual SENAI-SP, 6.4 Formato' },
  paginacao: {
    posicao: 'superior-direita',
    regra: 'Todas as páginas numeradas, inclusive a primeira, no canto superior direito.',
    todasAsPaginas: true,
    fonte: 'Manual SENAI-SP, 6.4.2 Paginação',
  },
  paginas: { min: 10, max: 30, fonte: 'Manual SENAI-SP, 6.4 Formato' },
  titulosSemIndicativo: { alinhamento: 'esquerda', fonte: 'Manual SENAI-SP, 6.4.1 Seções' },
}

/** Elementos estruturais reconhecíveis no texto. */
export const ELEMENTOS = {
  capa: { nome: 'Capa', dica: 'Primeira folha com instituição, autor, título, cidade e ano (letras maiúsculas, centralizadas, em negrito).' },
  folhaRosto: { nome: 'Folha de rosto', dica: 'Traz a natureza do trabalho ("Trabalho de conclusão de curso apresentado ao..."), orientador, cidade e ano.' },
  folhaAprovacao: { nome: 'Folha de aprovação', dica: 'Lista a banca examinadora e a data de aprovação.' },
  resumo: { nome: 'Resumo em português', dica: 'Parágrafo único que apresenta objetivo, método, resultados e conclusões.' },
  palavrasChave: { nome: 'Palavras-chave', dica: 'Logo abaixo do resumo: "Palavras-chave:" seguido de 3 a 5 termos separados por ponto e vírgula e finalizados por ponto.' },
  abstract: { nome: 'Resumo em língua estrangeira (Abstract)', dica: 'Tradução do resumo, com a mesma formatação.' },
  keywords: { nome: 'Keywords', dica: 'Tradução das palavras-chave.' },
  sumario: { nome: 'Sumário', dica: 'Lista das seções com a mesma grafia usada no texto e o número da página.' },
  introducao: { nome: 'Introdução', dica: 'Primeiro elemento textual: apresenta tema, objetivos e justificativa.' },
  desenvolvimento: { nome: 'Desenvolvimento', dica: 'Seções numeradas entre a introdução e a conclusão (fundamentação, método, resultados).' },
  conclusao: { nome: 'Conclusão / Considerações finais', dica: 'Último elemento textual: retoma objetivos e resultados.' },
  referencias: { nome: 'Referências', dica: 'Lista, em ordem alfabética, de todas as obras citadas no texto.' },
}

export const PROFILES = {
  monografia: {
    id: 'monografia',
    nome: 'TCC / Monografia',
    descricao: 'Trabalho acadêmico completo (NBR 14724): capa, folha de rosto, resumos, sumário, texto e referências.',
    formatacao: FORMATACAO_MONOGRAFIA,
    resumo: { min: 150, max: 500, fonte: 'Manual SENAI-SP, 5.2.9 Resumo' },
    palavrasChave: { min: 3, max: 5, fonte: 'Manual SENAI-SP, Apêndice A' },
    estrutura: {
      obrigatorios: ['capa', 'folhaRosto', 'folhaAprovacao', 'resumo', 'palavrasChave', 'abstract', 'sumario', 'introducao', 'desenvolvimento', 'conclusao', 'referencias'],
      recomendados: ['keywords'],
      fonte: 'Manual SENAI-SP, 5.1 Estrutura e Apêndice A',
    },
  },
  artigo: {
    id: 'artigo',
    nome: 'Artigo científico',
    descricao: 'Formato adotado pela maioria das Faculdades SENAI-SP (NBR 6022): Calibri 12, espaçamento simples, 10 a 30 páginas.',
    formatacao: FORMATACAO_ARTIGO,
    resumo: { min: 100, max: 250, fonte: 'Manual SENAI-SP, 6.1.3 Resumo' },
    palavrasChave: { min: 3, max: 5, fonte: 'Manual SENAI-SP, 6.1.3 Resumo' },
    estrutura: {
      obrigatorios: ['resumo', 'palavrasChave', 'abstract', 'keywords', 'introducao', 'desenvolvimento', 'conclusao', 'referencias'],
      recomendados: [],
      fonte: 'Manual SENAI-SP, 6 Artigo e Apêndice A',
    },
  },
  atividade: {
    id: 'atividade',
    nome: 'Trabalho / relatório de disciplina',
    descricao: 'Para atividades do dia a dia: mesma formatação do Manual, com estrutura simplificada (introdução, desenvolvimento, conclusão e referências).',
    formatacao: FORMATACAO_MONOGRAFIA,
    resumo: null,
    palavrasChave: null,
    estrutura: {
      obrigatorios: ['introducao', 'desenvolvimento', 'conclusao', 'referencias'],
      recomendados: ['capa', 'sumario'],
      fonte: 'Manual SENAI-SP, 5.3 e 5.4 (adaptado para atividades de disciplina)',
    },
  },
}

export function getProfile(id) {
  return PROFILES[id] || PROFILES.monografia
}

export function listProfiles() {
  return Object.values(PROFILES).map(({ id, nome, descricao }) => ({ id, nome, descricao }))
}
