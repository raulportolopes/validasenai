import { useMemo, useState } from 'react'
import { formatPaginas, findingsByPage } from '@validasenai/core'
import { Badge, Bar, CONFIANCA, ScoreRing, StatusIcon, Tip, copiar, STATUS_LABEL } from './ui.jsx'
import { baixarAnotado, baixarRelatorioPdf } from '../lib/engine.js'

const FILTROS = [
  ['problemas', 'Precisa de ajuste'],
  ['nao_conforme', 'Não conformes'],
  ['parcial', 'Parciais'],
  ['conforme', 'Conformes'],
  ['todos', 'Todos'],
]
const PRIORIDADE = { alta: 'Prioridade alta', media: 'Prioridade média', baixa: 'Prioridade baixa' }
const COR_LABEL = { nao_conforme: 'Não conforme', parcial: 'Parcial', plagio: 'Semelhança com fonte', ia: 'Indicador de IA (apoio)' }

/** Número do apontamento (o mesmo do arquivo anotado). */
function Num({ a }) {
  if (!a) return null
  return <span className={`num ${a.cor}`} title={`Apontamento nº ${a.n} (o mesmo número aparece no arquivo anotado)`}>{a.n}</span>
}

/** "p. 3–5 e 8" · "Quase todo o texto" · "Documento inteiro". */
function Onde({ paginas, abrangencia, aprox }) {
  if (abrangencia === 'documento') return <span className="onde">Documento inteiro</span>
  if (abrangencia === 'ausente') return <span className="onde">Não encontrado no trabalho</span>
  if (!paginas?.length) return null
  const txt = formatPaginas(paginas, aprox)
  return <span className="onde" title={aprox ? 'Página aproximada (±1): o DOCX não guarda a paginação' : 'Página do arquivo (como no leitor de PDF)'}>{abrangencia === 'geral' ? `Quase todo o texto · ${txt}` : txt}</span>
}

function Ocorrencias({ lista, max = 5, semPagina = false }) {
  const [todas, setTodas] = useState(false)
  if (!lista?.length) return null
  const vis = todas ? lista : lista.slice(0, max)
  return (
    <>
      <ul className="occ">
        {vis.map((o, i) => (
          <li key={i}>
            {!semPagina && o.pagina != null && <span className="pg">p. {o.aproximada ? '≈' : ''}{o.pagina}</span>}
            <span>
              {o.trecho && o.modo !== 'pagina' ? <q>{o.trecho}</q> : null}
              {o.nota ? <span className="nota">{o.trecho && o.modo !== 'pagina' ? ' — ' : ''}{o.nota}</span> : null}
            </span>
          </li>
        ))}
      </ul>
      {lista.length > max && <button type="button" className="linkbtn no-print" onClick={() => setTodas(!todas)}>{todas ? 'Mostrar menos' : `Ver todas as ${lista.length} ocorrências`}</button>}
    </>
  )
}

export default function Report({ rel, origem, onNovo }) {
  const [msg, setMsg] = useState(null)
  const c = rel.conformidade
  const aprox = !!rel.documento.paginasAproximadas
  const apIndex = useMemo(() => Object.fromEntries((rel.apontamentos || []).map((a) => [a.id, a])), [rel])
  const doCopy = async () => setMsg((await copiar(rel.resumoCopiavel)) ? 'Resumo copiado. Cole no sistema acadêmico ou no e-mail do aluno.' : 'Não foi possível copiar automaticamente: selecione o texto do resumo abaixo e copie.')
  const doPrint = () => {
    try { window.print() } catch { /* bloqueado */ }
    setMsg('Na janela de impressão, escolha "Salvar como PDF". Se nada abriu, seu navegador ou esta prévia bloqueou a impressão: use "Copiar resumo".')
  }
  return (
    <>
      <div className="print-only"><h1>ValidaSENAI — Relatório de análise</h1></div>
      <div className="card">
        <div className="report-head">
          <div>
            <p className="muted small" style={{ margin: 0 }}>Relatório de análise · {new Date(rel.geradoEm).toLocaleString('pt-BR')}</p>
            <h1 style={{ marginTop: 4 }}>{rel.documento.arquivo}</h1>
            <div className="row small">
              <span className="chip">{rel.perfil.nome}</span>
              <span className="chip">{rel.documento.formato.toUpperCase()}</span>
              {rel.documento.paginas ? <span className="chip">{rel.documento.paginas} página(s)</span> : null}
              <span className="chip">{rel.documento.palavras} palavras no corpo do texto</span>
            </div>
          </div>
          <div className="row no-print">
            <button className="btn" onClick={doPrint}>Exportar PDF</button>
            <button className="btn secondary" onClick={doCopy}>Copiar resumo</button>
            <button className="btn ghost" onClick={onNovo}>Nova análise</button>
          </div>
        </div>
        {msg && <div className="alert info no-print" role="status">{msg}</div>}
        <div className="kpis">
          <a className="kpi" href="#sec-conformidade">
            <ScoreRing value={c.pontuacao} label={`Conformidade ${c.pontuacao} de 100`} />
            <div><div className="lbl">Conformidade ABNT + SENAI</div><div className="small muted">{c.totais.conforme} conformes · {c.totais.parcial} parciais · {c.totais.nao_conforme} não conformes</div></div>
          </a>
          <a className="kpi" href="#sec-plagio">
            <div className="big">{rel.plagio.percentual}%</div>
            <div><div className="lbl">Semelhança com fontes</div><div className="small muted">{rel.plagio.trechos.length} trecho(s) · {rel.plagio.cobertura === 'web+acervo' ? 'web + acervo' : 'somente acervo local'}</div></div>
          </a>
          <a className="kpi" href="#sec-ia">
            <div className="big">{rel.ia.indicador ?? '—'}</div>
            <div><div className="lbl">Indicador de uso de IA <Badge status={rel.ia.faixa} /></div><div className="small muted">Apoio à decisão, não é prova</div></div>
          </a>
        </div>
      </div>

      <Anotado rel={rel} origem={origem} setMsg={setMsg} />

      <nav className="tabs no-print" aria-label="Seções do relatório">
        <a href="#sec-paginas">Por página ({(rel.apontamentos || []).length})</a>
        <a href="#sec-conformidade">Conformidade</a>
        <a href="#sec-plagio">Plágio / similaridade</a>
        <a href="#sec-ia">Uso de IA</a>
        <a href="#sec-melhorias">Plano de melhorias ({rel.melhorias.length})</a>
        <a href="#sec-resumo">Resumo copiável</a>
      </nav>

      <PorPagina rel={rel} />
      <Conformidade c={c} doc={rel.documento} apIndex={apIndex} aprox={aprox} />
      <Plagio p={rel.plagio} apontamentos={rel.apontamentos || []} aprox={aprox} />
      <IA ia={rel.ia} apIndex={apIndex} aprox={aprox} />
      <Melhorias itens={rel.melhorias} apontamentos={rel.apontamentos || []} aprox={aprox} />
      <section className="card" id="sec-resumo">
        <div className="section-title"><h2>Resumo para o aluno</h2><button className="btn secondary no-print" onClick={doCopy}>Copiar</button></div>
        <div className="copybox" tabIndex={0}>{rel.resumoCopiavel}</div>
      </section>
    </>
  )
}

function Conformidade({ c, doc, apIndex, aprox }) {
  const [filtro, setFiltro] = useState('problemas')
  const lista = useMemo(() => c.checks.filter((k) =>
    filtro === 'todos' ? true : filtro === 'problemas' ? k.status === 'nao_conforme' || k.status === 'parcial' : k.status === filtro), [c, filtro])
  return (
    <section className="card" id="sec-conformidade">
      <div className="section-title">
        <h2>Conformidade ABNT + Manual SENAI-SP</h2>
        <span className="row"><ScoreRing value={c.pontuacao} size={56} /><span className="muted small">pontuação geral<br />(itens ponderados)</span></span>
      </div>
      <div className="catbars">
        {c.categorias.map((k) => (
          <div className="catbar" key={k.nome}><b>{k.nome}</b><Bar value={k.pontuacao} /><span className="small">{k.pontuacao}/100</span></div>
        ))}
      </div>
      {doc.observacoesMedicao?.length > 0 && <div className="alert info small">{doc.observacoesMedicao.join(' ')}</div>}
      <div className="filters no-print" role="group" aria-label="Filtrar itens">
        {FILTROS.map(([k, t]) => <button key={k} aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{t} ({k === 'todos' ? c.checks.length : k === 'problemas' ? c.totais.nao_conforme + c.totais.parcial : c.totais[k]})</button>)}
      </div>
      {lista.length === 0 && <p className="muted">Nenhum item neste filtro.</p>}
      <ul className="checks">
        {lista.map((k) => (
          <li key={k.id}>
            <StatusIcon status={k.status} />
            <div>
              <div className="check-title">
                {k.criterio}
                <Tip fonte={k.fonte}>{k.dica}</Tip>
                <span className="chip">{k.categoria}</span>
                {k.confianca !== 'exata' && <span className="chip" title={CONFIANCA[k.confianca]?.dica}>{CONFIANCA[k.confianca]?.txt}</span>}
                <span className="print-only small">— {STATUS_LABEL[k.status]}</span>
              </div>
              <div className="cmp">
                <div><b>Encontrado</b>{k.encontrado}</div>
                <div><b>Esperado</b>{k.esperado}</div>
              </div>
              {k.detalhe && <p className="small" style={{ margin: '6px 0 0' }}>{k.detalhe}</p>}
              {(apIndex[k.id] || k.paginas?.length > 0) && (
                <div className="where">
                  <b>Onde</b>
                  <Num a={apIndex[k.id]} />
                  <Onde paginas={k.paginas} abrangencia={apIndex[k.id]?.abrangencia || k.abrangencia} aprox={aprox} />
                </div>
              )}
              {k.ocorrencias?.length > 0
                ? <Ocorrencias lista={k.ocorrencias} max={apIndex[k.id]?.abrangencia === 'geral' ? 3 : 5} />
                : k.exemplos?.length > 0 && <ul className="examples">{k.exemplos.map((e, i) => <li key={i}>{e}</li>)}</ul>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Plagio({ p, apontamentos, aprox }) {
  const numDe = (t) => apontamentos.find((a) => a.tipo === 'plagio' && a.titulo.includes(t.fonte.titulo))
  return (
    <section className="card" id="sec-plagio">
      <div className="section-title">
        <h2>Plágio / similaridade com fontes</h2>
        <Tip>Compara frases do trabalho com o acervo de fontes da escola e, se configurado, com resultados de busca na internet. Citações entre aspas não entram na comparação.</Tip>
      </div>
      <div className="row small" style={{ marginBottom: 10 }}>
        {p.provedores.map((pv) => <span key={pv.id} className="row" style={{ gap: 6 }}>{pv.nome}: <Badge status={pv.status} /></span>)}
      </div>
      <div className={`alert ${p.cobertura === 'web+acervo' ? 'info' : 'warn'} small`}>{p.aviso}</div>
      {p.trechos.length === 0 ? <p>Nenhum trecho com alta semelhança foi encontrado nas fontes verificadas.</p> : (
        <>
          <p><b>{p.percentual}%</b> do texto está em trechos semelhantes a outras fontes{p.paginas?.length ? <> ({formatPaginas(p.paginas, aprox)})</> : null}.</p>
          {p.trechos.map((t, i) => (
            <div className="excerpt" key={i}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span className="row" style={{ gap: 8 }}>
                  <Num a={numDe(t)} />
                  <b>{t.similaridade}% de semelhança</b>
                  {t.ocorrencia?.pagina != null && <span className="pg">p. {aprox ? '≈' : ''}{t.ocorrencia.pagina}</span>}
                </span>
                <span className="small">{t.fonte.url ? <a href={t.fonte.url} target="_blank" rel="noreferrer">{t.fonte.titulo}</a> : t.fonte.titulo} <span className="chip">{t.fonte.tipo}</span></span>
              </div>
              <p style={{ margin: '6px 0 0' }}><mark>{t.trecho}</mark></p>
            </div>
          ))}
        </>
      )}
    </section>
  )
}

function IA({ ia, apIndex, aprox }) {
  return (
    <section className="card" id="sec-ia">
      <div className="section-title">
        <h2>Estimativa de uso de IA</h2>
        <Badge status={ia.faixa}>{ia.faixa === 'inconclusivo' ? 'Inconclusivo' : `Indício ${STATUS_LABEL[ia.faixa].toLowerCase()}`}</Badge>
      </div>
      <div className="alert warn small"><b>Atenção:</b> {ia.aviso}</div>
      {ia.indicador != null ? (
        <div style={{ maxWidth: 560, margin: '18px 0' }}>
          <div className="meter" role="img" aria-label={`Indicador ${ia.indicador} de 100`}><span className="needle" style={{ left: `${ia.indicador}%` }} /></div>
          <div className="meter-scale"><span>0 · baixo</span><span>35</span><span>65</span><span>elevado · 100</span></div>
          <p style={{ marginTop: 8 }}>Indicador: <b>{ia.indicador}/100</b> · confiança {ia.confianca} ({ia.palavrasAnalisadas} palavras analisadas)</p>
        </div>
      ) : <p>O texto tem menos de 250 palavras; não há base suficiente para uma estimativa.</p>}
      {ia.artefatos?.length > 0 && <div className="alert err small"><Num a={apIndex['ia-artefatos']} /> <b>Vestígios de copiar/colar de ferramenta:</b> {ia.artefatos.join('; ')}.{ia.artefatosOcorrencias?.length ? ` ${formatPaginas([...new Set(ia.artefatosOcorrencias.map((o) => o.pagina).filter((x) => x != null))].sort((a, b) => a - b), aprox)}.` : ''}</div>}
      <h3>Sinais observados</h3>
      <div className="signals">
        {ia.sinais.map((s) => (
          <div className="signal" key={s.id}>
            <div>
              <b>{s.nome}</b>
              <p className="small muted" style={{ margin: '2px 0 4px' }}>{s.explicacao}</p>
              <p className="small" style={{ margin: 0 }}>{s.leitura}{s.exemplos?.length ? ` Ex.: ${s.exemplos.join(', ')}.` : ''}</p>
              {s.paginas?.length > 0 && <div className="where small"><b>Onde</b><Num a={apIndex['ia-expressoes']} /><Onde paginas={s.paginas} aprox={aprox} /></div>}
              {s.ocorrencias?.length > 0 && <Ocorrencias lista={s.ocorrencias} max={3} />}
            </div>
            <div>
              <span className="small muted">peso no indicador</span>
              <Bar value={s.escore == null ? 0 : s.escore * 100} color={s.escore == null ? '#c7ccd4' : s.escore >= 0.65 ? 'var(--bad)' : s.escore >= 0.35 ? 'var(--warn)' : 'var(--ok)'} />
              <span className="small">{s.escore == null ? 'sem dados' : `${Math.round(s.escore * 100)}/100`}</span>
            </div>
          </div>
        ))}
      </div>
      {ia.destaques?.length > 0 && (
        <>
          <h3 style={{ marginTop: 18 }}>Parágrafos com mais sinais</h3>
          {ia.destaques.map((d, i) => (
            <div className="excerpt" key={i}>
              <span className="row" style={{ gap: 8 }}>
                <Num a={apIndex['ia-paragrafos']} />
                <b className="small">{d.indicador}/100</b>
                {d.ocorrencia?.pagina != null && <span className="pg">p. {aprox ? '≈' : ''}{d.ocorrencia.pagina}</span>}
              </span>
              <p style={{ margin: '4px 0 0' }}>{d.trecho}</p>
            </div>
          ))}
        </>
      )}
      <p className="small muted" style={{ marginTop: 12 }}>Método: {ia.metodo} Revisor externo: <Badge status={ia.externo.status} />{ia.externo.observacao ? ` ${ia.externo.observacao}` : ''}</p>
    </section>
  )
}

function Melhorias({ itens, apontamentos, aprox }) {
  const byN = Object.fromEntries(apontamentos.map((a) => [a.n, a]))
  return (
    <section className="card" id="sec-melhorias">
      <div className="section-title"><h2>Plano de melhorias</h2><span className="muted small">Ordenado por prioridade · linguagem pronta para devolver ao aluno</span></div>
      {itens.length === 0 ? <p>Nenhuma melhoria necessária nos itens verificados.</p> : (
        <div className="plan">
          {itens.map((m, i) => (
            <article className="plan-item" key={m.id}>
              <header>
                <Badge status={m.prioridade}>{PRIORIDADE[m.prioridade]}</Badge><b>{i + 1}. {m.titulo}</b><span className="chip">{m.categoria}</span>
                <span className="where" style={{ marginLeft: 'auto' }}>
                  {[].concat(m.n ?? []).map((n) => <Num key={n} a={byN[n]} />)}
                  <Onde paginas={m.paginas} abrangencia={m.abrangencia} aprox={aprox} />
                </span>
              </header>
              <div className="before-after">
                <div>
                  <h4>O QUE FOI ENCONTRADO</h4>
                  <p style={{ margin: 0 }}>{m.problema}</p>
                  {m.ocorrencias?.length > 0 && m.abrangencia === 'pontual'
                    ? <Ocorrencias lista={m.ocorrencias} max={3} />
                    : m.exemplos?.length > 0 && <ul className="examples">{m.exemplos.slice(0, 3).map((e, j) => <li key={j}>{e}</li>)}</ul>}
                </div>
                <div>
                  <h4>COMO CORRIGIR</h4>
                  <p style={{ margin: 0 }}>{m.comoCorrigir}</p>
                  {m.esperado && <p className="small muted" style={{ margin: '6px 0 0' }}>Padrão: {m.esperado}</p>}
                </div>
              </div>
              <footer>Referência: {m.referencia}</footer>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

/** Painel para baixar o próprio trabalho com as marcações. */
function Anotado({ rel, origem, setMsg }) {
  const [incluir, setIncluir] = useState({ conformidade: true, plagio: true, ia: true })
  const [gerando, setGerando] = useState(null)
  const fmt = rel.documento.formato
  const podeAnotar = !!origem && (fmt === 'pdf' || fmt === 'docx')
  const n = (rel.apontamentos || []).filter((a) => incluir[a.tipo]).length
  const run = async (tipo) => {
    setGerando(tipo)
    try {
      if (tipo === 'anotado') await baixarAnotado(rel, origem, { incluir })
      else await baixarRelatorioPdf(rel, { incluir })
      setMsg(`Arquivo gerado: confira a pasta de downloads. Se nada foi baixado, seu navegador (ou esta prévia) bloqueou o download.`)
    } catch (e) {
      setMsg(`Não foi possível gerar o arquivo: ${e.message}`)
    } finally {
      setGerando(null)
    }
  }
  const opc = [['conformidade', 'Conformidade (ABNT + Manual)'], ['plagio', 'Semelhança com fontes'], ['ia', 'Indicador de IA']]
  return (
    <section className="card annotate no-print" id="sec-anotado" aria-labelledby="anotado-titulo">
      <div className="annotate-grid">
        <div>
          <h2 id="anotado-titulo">Analisar no próprio trabalho</h2>
          <p style={{ marginTop: 4 }}>
            <b>{n} apontamento(s)</b> numerado(s), cada um com a página onde ocorre.{' '}
            {fmt === 'pdf' && 'O PDF anotado traz os trechos destacados em cores, o número de cada apontamento na margem e, nas últimas páginas, a explicação de cada número.'}
            {fmt === 'docx' && 'O DOCX anotado abre no Word com um comentário em cada parágrafo apontado (o texto do aluno não é alterado).'}
            {fmt !== 'pdf' && fmt !== 'docx' && 'Para este formato, baixe o relatório em PDF.'}
          </p>
          <div className="legend small" aria-label="Legenda das cores">
            {Object.entries(COR_LABEL).map(([k, t]) => <span key={k}><i className={`sw ${k}`} />{t}</span>)}
          </div>
          <fieldset className="incluir">
            <legend className="small muted">Incluir no arquivo</legend>
            {opc.map(([k, t]) => (
              <label key={k} className="small"><input type="checkbox" checked={incluir[k]} onChange={() => setIncluir({ ...incluir, [k]: !incluir[k] })} /> {t}</label>
            ))}
          </fieldset>
        </div>
        <div className="annotate-actions">
          <button className="btn" disabled={!podeAnotar || !!gerando} onClick={() => run('anotado')}>{gerando === 'anotado' ? 'Gerando…' : `Baixar trabalho anotado (.${fmt === 'docx' ? 'docx' : 'pdf'})`}</button>
          <button className="btn secondary" disabled={!!gerando} onClick={() => run('relatorio')}>{gerando === 'relatorio' ? 'Gerando…' : 'Baixar relatório em PDF'}</button>
          <p className="small muted" style={{ margin: 0 }}>{podeAnotar ? 'Gerado no seu navegador: o arquivo não é enviado a lugar nenhum.' : 'O arquivo original não está disponível para anotar; baixe o relatório em PDF.'}</p>
        </div>
      </div>
    </section>
  )
}

/** Apontamentos agrupados por página do trabalho. */
function PorPagina({ rel }) {
  const aprox = !!rel.documento.paginasAproximadas
  const { gerais, paginas } = useMemo(() => findingsByPage(rel.apontamentos || []), [rel])
  const total = (rel.apontamentos || []).length
  return (
    <section className="card" id="sec-paginas">
      <div className="section-title">
        <h2>Apontamentos por página</h2>
        <span className="muted small">{rel.documento.notaPaginas}</span>
      </div>
      {total === 0 && <p>Nenhum apontamento: o trabalho atende aos critérios verificados.</p>}
      {gerais.length > 0 && (
        <div className="page-group">
          <h3>Valem para o trabalho todo</h3>
          <ul className="pg-items">
            {gerais.map(({ f }) => (
              <li key={f.n}>
                <Num a={f} />
                <div>
                  <b>{f.titulo}</b> <span className={`tag-label ${f.cor}`}>{COR_LABEL[f.cor]}</span>
                  <div className="small muted">{f.abrangencia === 'ausente' ? 'Elemento não encontrado no trabalho.' : f.encontrado}{f.abrangencia === 'geral' ? ` — quase todo o texto (${formatPaginas(f.paginas, aprox)})` : ''}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {paginas.map(({ pagina, itens }) => (
        <div className="page-group" key={pagina}>
          <h3>Página {aprox ? '≈' : ''}{pagina}</h3>
          <ul className="pg-items">
            {itens.map(({ f, ocorrencias }) => (
              <li key={f.n}>
                <Num a={f} />
                <div>
                  <b>{f.titulo}</b> <span className={`tag-label ${f.cor}`}>{COR_LABEL[f.cor]}</span>
                  <Ocorrencias lista={ocorrencias} max={3} semPagina />
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}
