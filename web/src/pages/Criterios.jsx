import { PROFILES } from '../lib/engine.js'

const fmt = (n) => String(n).replace('.', ',')

export default function Criterios() {
  const m = PROFILES.monografia
  const a = PROFILES.artigo
  const linhas = [
    ['Papel', 'A4 (21 × 29,7 cm)', 'A4 (21 × 29,7 cm)', '2.1'],
    ['Fonte', `${m.formatacao.fonte.familias[0]} ${m.formatacao.fonte.tamanho}`, `${a.formatacao.fonte.familias[0]} ${a.formatacao.fonte.tamanho}`, '2.1 · 6.4'],
    ['Fonte menor (10)', 'Citações longas, notas, paginação, legendas e fontes das ilustrações', 'Idem, e também títulos de ilustrações e tabelas', '2.1 · 6.4'],
    ['Margens', 'Superior e esquerda 3 cm; inferior e direita 2 cm', 'Igual', '2.2'],
    ['Alinhamento', 'Justificado', 'Justificado', '2.2'],
    ['Entrelinha', `${fmt(m.formatacao.espacamento.entrelinhas)} (simples em citações longas, notas, legendas, referências e natureza do trabalho)`, 'Simples (1,0) em todo o artigo', '2.3 · 6.4'],
    ['Recuo de parágrafo', '1,25 cm (exceto resumos)', '1,25 cm (exceto resumos)', '2.3'],
    ['Paginação', 'Contada desde a folha de rosto; exibida a partir da Introdução, canto superior direito', 'Todas as páginas, inclusive a primeira, canto superior direito', '2.8 · 6.4.2'],
    ['Seções', '1 PRIMÁRIA (maiúsc., negrito) · 1.1 Secundária (negrito) · 1.1.1 Terciária (negrito e itálico) · 1.1.1.1 (itálico) · 1.1.1.1.1 (sublinhado); sem ponto ou hífen após o número', 'Igual', '2.4'],
    ['Títulos sem número', 'Centralizados (Resumo, Sumário, Referências…)', 'Alinhados à esquerda', '2.5 · 6.4.1'],
    ['Resumo', `${m.resumo.min} a ${m.resumo.max} palavras, parágrafo único`, `${a.resumo.min} a ${a.resumo.max} palavras, parágrafo único`, '5.2.9 · 6.1.3'],
    ['Palavras-chave', '3 a 5, minúsculas, separadas por ponto e vírgula, ponto final', 'Igual', 'Apêndice A'],
    ['Extensão', '—', '10 a 30 páginas', '6.4'],
    ['Citação direta curta', 'Entre aspas, com autor, ano e página', 'Igual', '3.1'],
    ['Citação longa (> 3 linhas)', 'Recuo de 4 cm, fonte 10, espaço simples, sem aspas', 'Igual', '3.1'],
    ['Autoria na citação', 'Início da frase: Silva (2018). Entre parênteses: (SILVA, 2018)', 'Igual', '3'],
    ['Referências', 'Ordem alfabética, alinhadas à esquerda, espaço simples, separadas por uma linha em branco; on-line com "Disponível em" e "Acesso em"', 'Igual', '4'],
    ['Siglas', 'Nome por extenso seguido da sigla entre parênteses na 1ª ocorrência', 'Igual', '2.9'],
    ['Ilustrações', '"Figura 1 – Título" acima; "Fonte: ..." abaixo (obrigatória)', 'Título e fonte com recuo de 1,25 cm', '2.11'],
  ]
  return (
    <>
      <h1>Critérios verificados</h1>
      <p className="muted" style={{ maxWidth: '72ch' }}>Regras extraídas do <i>Manual de normalização de trabalhos acadêmicos</i> do Ensino Superior SENAI-SP (março de 2023), baseado nas normas ABNT. O Manual permite convenções próprias de cada curso ou unidade: os valores podem ser ajustados no arquivo <code>core/src/profiles.js</code>.</p>
      <div className="card">
        <table className="plain stack">
          <thead><tr><th>Elemento</th><th>TCC / monografia</th><th>Artigo</th><th>Seção do Manual</th></tr></thead>
          <tbody>{linhas.map((l) => <tr key={l[0]}><td><b>{l[0]}</b></td><td>{l[1]}</td><td>{l[2]}</td><td className="small muted">{l[3]}</td></tr>)}</tbody>
        </table>
      </div>
      <div className="card">
        <h2>Estrutura obrigatória por tipo</h2>
        <div className="grid3">
          {Object.values(PROFILES).map((p) => (
            <div className="box" key={p.id}><h3>{p.nome}</h3><p className="small muted">{p.descricao}</p><p className="small"><b>Obrigatórios:</b> {p.estrutura.obrigatorios.length} elementos verificados{p.estrutura.recomendados.length ? `; ${p.estrutura.recomendados.length} recomendados` : ''}.</p></div>
          ))}
        </div>
        <p className="small muted" style={{ marginTop: 12 }}>Observação: a NBR 10520 foi atualizada em 2023 e passou a aceitar o sobrenome em maiúsculas e minúsculas dentro dos parênteses. O Manual SENAI-SP (março/2023) segue a versão de 2002, adotada aqui como padrão.</p>
      </div>
    </>
  )
}
