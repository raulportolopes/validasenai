import { useMemo, useState } from 'react'
import { Badge, Bar, CONFIANCA, ScoreRing, StatusIcon, Tip, copiar, STATUS_LABEL } from './ui.jsx'

const FILTROS = [
  ['problemas', 'Precisa de ajuste'],
  ['nao_conforme', 'Não conformes'],
  ['parcial', 'Parciais'],
  ['conforme', 'Conformes'],
  ['todos', 'Todos'],
]
const PRIORIDADE = { alta: 'Prioridade alta', media: 'Prioridade média', baixa: 'Prioridade baixa' }

export default function Report({ rel, onNovo }) {
  const [msg, setMsg] = useState(null)
  const c = rel.conformidade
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

      <nav className="tabs no-print" aria-label="Seções do relatório">
        <a href="#sec-conformidade">Conformidade</a>
        <a href="#sec-plagio">Plágio / similaridade</a>
        <a href="#sec-ia">Uso de IA</a>
        <a href="#sec-melhorias">Plano de melhorias ({rel.melhorias.length})</a>
        <a href="#sec-resumo">Resumo copiável</a>
      </nav>

      <Conformidade c={c} doc={rel.documento} />
      <Plagio p={rel.plagio} />
      <IA ia={rel.ia} />
      <Melhorias itens={rel.melhorias} />
      <section className="card" id="sec-resumo">
        <div className="section-title"><h2>Resumo para o aluno</h2><button className="btn secondary no-print" onClick={doCopy}>Copiar</button></div>
        <div className="copybox" tabIndex={0}>{rel.resumoCopiavel}</div>
      </section>
    </>
  )
}

function Conformidade({ c, doc }) {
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
              {k.exemplos?.length > 0 && <ul className="examples">{k.exemplos.map((e, i) => <li key={i}>{e}</li>)}</ul>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Plagio({ p }) {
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
          <p><b>{p.percentual}%</b> do texto está em trechos semelhantes a outras fontes.</p>
          {p.trechos.map((t, i) => (
            <div className="excerpt" key={i}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <b>{t.similaridade}% de semelhança</b>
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

function IA({ ia }) {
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
      {ia.artefatos?.length > 0 && <div className="alert err small"><b>Vestígios de copiar/colar de ferramenta:</b> {ia.artefatos.join('; ')}.</div>}
      <h3>Sinais observados</h3>
      <div className="signals">
        {ia.sinais.map((s) => (
          <div className="signal" key={s.id}>
            <div>
              <b>{s.nome}</b>
              <p className="small muted" style={{ margin: '2px 0 4px' }}>{s.explicacao}</p>
              <p className="small" style={{ margin: 0 }}>{s.leitura}{s.exemplos?.length ? ` Ex.: ${s.exemplos.join(', ')}.` : ''}</p>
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
          {ia.destaques.map((d, i) => <div className="excerpt" key={i}><b className="small">{d.indicador}/100</b><p style={{ margin: '4px 0 0' }}>{d.trecho}</p></div>)}
        </>
      )}
      <p className="small muted" style={{ marginTop: 12 }}>Método: {ia.metodo} Revisor externo: <Badge status={ia.externo.status} />{ia.externo.observacao ? ` ${ia.externo.observacao}` : ''}</p>
    </section>
  )
}

function Melhorias({ itens }) {
  return (
    <section className="card" id="sec-melhorias">
      <div className="section-title"><h2>Plano de melhorias</h2><span className="muted small">Ordenado por prioridade · linguagem pronta para devolver ao aluno</span></div>
      {itens.length === 0 ? <p>Nenhuma melhoria necessária nos itens verificados.</p> : (
        <div className="plan">
          {itens.map((m, i) => (
            <article className="plan-item" key={m.id}>
              <header><Badge status={m.prioridade}>{PRIORIDADE[m.prioridade]}</Badge><b>{i + 1}. {m.titulo}</b><span className="chip">{m.categoria}</span></header>
              <div className="before-after">
                <div>
                  <h4>O QUE FOI ENCONTRADO</h4>
                  <p style={{ margin: 0 }}>{m.problema}</p>
                  {m.exemplos?.length > 0 && <ul className="examples">{m.exemplos.slice(0, 3).map((e, j) => <li key={j}>{e}</li>)}</ul>}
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
