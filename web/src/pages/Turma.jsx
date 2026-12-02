import { useEffect, useMemo, useRef, useState } from 'react'
import { carregarExemplo, compararTurma, detalharPar, EXEMPLOS } from '../lib/engine.js'
import { Badge, Dropzone, Loading, Tip, copiar } from '../components/ui.jsx'

const corDe = (v, lim) => (v > lim.alta ? ['var(--bad-bg)', 'var(--bad)'] : v > lim.atencao ? ['var(--warn-bg)', 'var(--warn)'] : ['var(--ok-bg)', 'var(--ok)'])
const pct = (v) => `${Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
const nomeCurto = (n) => n.replace(/\.(pdf|docx|txt)$/i, '').replace(/^aluno_/, '').replace(/_/g, ' ')

export default function Turma({ ambiente }) {
  const [files, setFiles] = useState([])
  const [opts, setOpts] = useState({ limiares: { atencao: 30, alta: 60 }, ignorarCitacoes: true, ignorarModelo: true })
  const [estado, setEstado] = useState({ fase: 'inicio' })
  const [par, setPar] = useState(null)

  const rodar = async (entrada) => {
    setEstado({ fase: 'analisando' }); setPar(null)
    try { setEstado({ fase: 'pronto', lote: await compararTurma(ambiente.modo, entrada, opts) }) } catch (e) { setEstado({ fase: 'erro', erro: e.message }) }
  }
  const exemplo = async () => {
    try {
      const xs = await Promise.all(EXEMPLOS.turma.map((a) => carregarExemplo(ambiente.modo, a, 'turma/')))
      rodar(xs[0].file ? { files: xs.map((x) => x.file) } : { modelos: xs.map((x) => x.modelo) })
    } catch (e) { setEstado({ fase: 'erro', erro: e.message }) }
  }
  const addFiles = (fs) => setFiles((cur) => [...cur, ...fs.filter((f) => !cur.some((c) => c.name === f.name && c.size === f.size))])

  if (estado.fase === 'analisando') return <Loading>Comparando os trabalhos entre si…</Loading>
  if (estado.fase === 'pronto') return <Resultado lote={estado.lote} par={par} setPar={setPar} onNovo={() => { setEstado({ fase: 'inicio' }); setFiles([]) }} />

  return (
    <>
      <h1>Comparar turma (mesmo tema)</h1>
      <p className="muted">Envie os trabalhos de uma mesma atividade. Cada par de alunos é comparado e você vê onde há trechos iguais.</p>
      {estado.fase === 'erro' && <div className="alert err" role="alert"><b>Não foi possível comparar.</b> {estado.erro}</div>}
      <div className="card">
        <h3>1. Trabalhos da turma <span className="muted small">(mínimo 2)</span></h3>
        <Dropzone multiple files={files} onFiles={addFiles} />
        {files.length > 0 && <button className="btn ghost" onClick={() => setFiles([])}>Limpar lista</button>}
      </div>
      <div className="card">
        <h3>2. Critérios de alerta</h3>
        <div className="settings">
          <label className="field">Atenção acima de {opts.limiares.atencao}%
            <input type="range" min="5" max="90" value={opts.limiares.atencao} onChange={(e) => setOpts({ ...opts, limiares: { ...opts.limiares, atencao: Math.min(+e.target.value, opts.limiares.alta - 5) } })} />
          </label>
          <label className="field">Alta semelhança acima de {opts.limiares.alta}%
            <input type="range" min="10" max="95" value={opts.limiares.alta} onChange={(e) => setOpts({ ...opts, limiares: { ...opts.limiares, alta: Math.max(+e.target.value, opts.limiares.atencao + 5) } })} />
          </label>
          <label className="check"><input type="checkbox" checked={opts.ignorarModelo} onChange={(e) => setOpts({ ...opts, ignorarModelo: e.target.checked })} />
            <span>Desconsiderar trechos presentes em metade ou mais da turma (enunciado, modelo do professor, estrutura do tema) <Tip>Quando um trecho aparece em muitos trabalhos, ele normalmente veio do enunciado ou do modelo entregue pelo professor e não indica cópia entre colegas. Exige pelo menos 3 trabalhos.</Tip></span>
          </label>
          <label className="check"><input type="checkbox" checked={opts.ignorarCitacoes} onChange={(e) => setOpts({ ...opts, ignorarCitacoes: e.target.checked })} />
            <span>Desconsiderar citações diretas entre aspas <Tip>Alunos que citam corretamente a mesma fonte não devem ser marcados como cópia.</Tip></span>
          </label>
        </div>
      </div>
      <div className="row">
        <button className="btn" disabled={files.length < 2} onClick={() => rodar({ files })}>Comparar {files.length || ''} trabalhos</button>
        <span className="muted small">ou</span>
        <button className="btn secondary" onClick={exemplo}>Usar exemplo: turma com 5 trabalhos</button>
      </div>
    </>
  )
}

function Resultado({ lote, par, setPar, onNovo }) {
  const lim = lote.limiares
  const docs = lote.documentos
  const nome = (id) => nomeCurto(docs.find((d) => d.id === id)?.nome || id)
  const alta = lote.pares.filter((p) => p.nivel === 'alta').length
  const atencao = lote.pares.filter((p) => p.nivel === 'atencao').length
  const [msg, setMsg] = useState(null)
  const parRef = useRef(null)
  const abrir = (a, b) => { setPar({ a, b }); setTimeout(() => parRef.current?.scrollIntoView({ behavior: 'smooth' }), 50) }
  const resumo = useMemo(() => [
    `Comparação da turma — ${docs.length} trabalhos, ${lote.pares.length} pares`,
    `Limiares: atenção > ${lim.atencao}%, alta > ${lim.alta}%`,
    ...lote.pares.filter((p) => p.nivel !== 'ok').map((p) => `• ${nome(p.a)} × ${nome(p.b)}: ${pct(p.similaridade)} (${p.nivel === 'alta' ? 'alta semelhança' : 'atenção'}) — ${p.indicio}`),
    alta + atencao === 0 ? 'Nenhum par acima dos limiares.' : '',
  ].join('\n'), [lote])

  return (
    <>
      <div className="card">
        <div className="report-head">
          <div>
            <h1>Matriz de similaridade da turma</h1>
            <div className="row">
              <span className="chip">{docs.length} trabalhos</span><span className="chip">{lote.pares.length} pares comparados</span>
              <Badge status="alta">{alta} par(es) com alta semelhança</Badge><Badge status="atencao">{atencao} em atenção</Badge>
            </div>
          </div>
          <div className="row no-print">
            <button className="btn secondary" onClick={async () => setMsg((await copiar(resumo)) ? 'Resumo copiado.' : 'Não foi possível copiar.')}>Copiar resumo</button>
            <button className="btn secondary" onClick={() => { try { window.print() } catch { /* */ } }}>Exportar PDF</button>
            <button className="btn ghost" onClick={onNovo}>Nova comparação</button>
          </div>
        </div>
        {msg && <div className="alert info" role="status">{msg}</div>}
        {lote.falhas?.length > 0 && <div className="alert warn">Não foi possível ler: {lote.falhas.map((f) => `${f.arquivo} (${f.erro})`).join('; ')}</div>}
        {lote.modelo?.shingles > 0 && <p className="small muted">Trechos comuns a {lote.modelo.minimoDocumentos}+ trabalhos (enunciado/modelo) foram desconsiderados: {lote.modelo.shingles} sequências de {lote.parametros.k} palavras.</p>}
      </div>

      <section className="card">
        <div className="section-title"><h2>Matriz</h2><span className="muted small">Clique numa célula para ver os trechos lado a lado</span></div>
        <div className="matrix-wrap">
          <table className="matrix">
            <thead><tr><th aria-label="Aluno" style={{ writingMode: 'horizontal-tb', transform: 'none' }} />{docs.map((d) => <th key={d.id} scope="col" title={d.nome}>{nomeCurto(d.nome)}</th>)}</tr></thead>
            <tbody>
              {docs.map((d, i) => (
                <tr key={d.id}>
                  <th scope="row" title={d.nome}>{nomeCurto(d.nome)}</th>
                  {docs.map((e, j) => {
                    if (i === j) return <td key={e.id} className="self">—</td>
                    const v = lote.matriz[i][j]
                    const [bg, fg] = corDe(v, lim)
                    return <td key={e.id} style={{ background: bg, color: fg }}><button onClick={() => abrir(d.id, e.id)} aria-label={`${nomeCurto(d.nome)} e ${nomeCurto(e.nome)}: ${v}%`}>{Math.round(v)}%</button></td>
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="legend">
          <span><i style={{ background: 'var(--ok-bg)', border: '1px solid var(--ok)' }} /> até {lim.atencao}%: esperado</span>
          <span><i style={{ background: 'var(--warn-bg)', border: '1px solid var(--warn)' }} /> {lim.atencao}–{lim.alta}%: atenção</span>
          <span><i style={{ background: 'var(--bad-bg)', border: '1px solid var(--bad)' }} /> acima de {lim.alta}%: alta semelhança</span>
          <Tip>Porcentagem do texto do trabalho menor que também aparece no outro, em sequências de {lote.parametros.k} palavras iguais. Paráfrases elaboradas exigem comparação semântica (integração externa).</Tip>
        </div>
      </section>

      <section className="card">
        <h2>Ranking de pares</h2>
        <ol className="ranking">
          {lote.pares.slice(0, 15).map((p) => (
            <li key={p.a + p.b}>
              <button onClick={() => abrir(p.a, p.b)}>
                <span><b>{nome(p.a)} × {nome(p.b)}</b><br /><span className="small muted">{p.indicio}</span></span>
                <span className="hide-sm"><Badge status={p.nivel} /></span>
                <span className="pct">{pct(p.similaridade)}</span>
              </button>
            </li>
          ))}
        </ol>
      </section>

      <div ref={parRef}>{par && <ParLadoALado lote={lote} a={par.a} b={par.b} onClose={() => setPar(null)} />}</div>
    </>
  )
}

function marcar(texto, trechos, modelo, ladoKey, ativo) {
  const marks = [
    ...trechos.map((t, i) => ({ ...t[ladoKey], tipo: 'copia', i })),
    ...modelo.map((m) => ({ ...m, tipo: 'modelo' })),
  ].sort((x, y) => x.start - y.start)
  const out = []
  let pos = 0
  for (const m of marks) {
    if (m.end <= pos) continue
    const ini = Math.max(m.start, pos)
    out.push(texto.slice(pos, ini))
    out.push(<mark key={`${m.tipo}-${ini}`} id={m.tipo === 'copia' ? `${ladoKey}-${m.i}` : undefined} className={`${m.tipo === 'modelo' ? 'model' : ''} ${m.tipo === 'copia' && m.i === ativo ? 'active' : ''}`}>{texto.slice(ini, m.end)}</mark>)
    pos = m.end
  }
  out.push(texto.slice(pos))
  return out
}

function ParLadoALado({ lote, a, b, onClose }) {
  const [d, setD] = useState(null)
  const [erro, setErro] = useState(null)
  const [ativo, setAtivo] = useState(0)
  useEffect(() => { setD(null); setErro(null); detalharPar(lote, a, b).then(setD).catch((e) => setErro(e.message)) }, [a, b])
  useEffect(() => {
    if (!d) return
    for (const lado of ['a', 'b']) document.getElementById(`${lado}-${ativo}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [ativo, d])
  if (erro) return <div className="alert err">{erro}</div>
  if (!d) return <Loading>Localizando trechos coincidentes…</Loading>
  return (
    <section className="card" aria-label="Comparação lado a lado">
      <div className="section-title">
        <h2>{nomeCurto(d.a.nome)} × {nomeCurto(d.b.nome)}: {pct(d.similaridade)}</h2>
        <button className="btn ghost no-print" onClick={onClose}>Fechar</button>
      </div>
      <p className="small">{pct(d.aEmB)} do texto de {nomeCurto(d.a.nome)} aparece em {nomeCurto(d.b.nome)}; {pct(d.bEmA)} no sentido inverso. {d.trechos.length} trecho(s) coincidente(s); o maior tem {d.trechos[0]?.palavras || 0} palavras.</p>
      <div className="legend" style={{ marginBottom: 10 }}>
        <span><i style={{ background: 'var(--hl)' }} /> trecho igual entre os dois</span>
        <span><i style={{ background: 'var(--hl-model)' }} /> comum à turma (enunciado/modelo)</span>
      </div>
      {d.trechos.length > 0 && (
        <div className="row no-print" style={{ marginBottom: 10 }}>
          <button className="btn secondary" disabled={ativo <= 0} onClick={() => setAtivo(ativo - 1)}>← Trecho anterior</button>
          <span className="small">Trecho {ativo + 1} de {d.trechos.length} ({d.trechos[ativo].palavras} palavras)</span>
          <button className="btn secondary" disabled={ativo >= d.trechos.length - 1} onClick={() => setAtivo(ativo + 1)}>Próximo trecho →</button>
        </div>
      )}
      <div className="side">
        <div><h3>{nomeCurto(d.a.nome)}</h3><div className="doctext">{marcar(d.a.texto, d.trechos, d.trechosModelo.a, 'a', ativo)}</div></div>
        <div><h3>{nomeCurto(d.b.nome)}</h3><div className="doctext">{marcar(d.b.texto, d.trechos, d.trechosModelo.b, 'b', ativo)}</div></div>
      </div>
      <p className="small muted" style={{ marginTop: 12 }}>Como interpretar: trechos longos e idênticos indicam cópia entre colegas ou de uma mesma fonte; trechos cinza vieram do enunciado ou modelo comum; semelhanças curtas e espalhadas costumam ser coincidência estrutural do tema.</p>
    </section>
  )
}
