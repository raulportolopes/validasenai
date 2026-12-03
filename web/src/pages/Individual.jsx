import { useState } from 'react'
import { analisarIndividual, carregarExemplo, EXEMPLOS, perfis, origemArquivo } from '../lib/engine.js'
import { Dropzone, Loading } from '../components/ui.jsx'
import Report from '../components/Report.jsx'

export default function Individual({ ambiente }) {
  const [file, setFile] = useState(null)
  const [perfil, setPerfil] = useState('monografia')
  const [estado, setEstado] = useState({ fase: 'inicio' })

  const rodar = async (entrada, p = perfil) => {
    setEstado({ fase: 'analisando', nome: entrada.file?.name || entrada.modelo?.fileName })
    try {
      const rel = await analisarIndividual(ambiente.modo, entrada, p)
      setEstado({ fase: 'pronto', rel, origem: entrada.original || (entrada.file ? origemArquivo(entrada.file) : null) })
    } catch (e) {
      setEstado({ fase: 'erro', erro: e.message })
    }
  }
  const exemplo = async (ex) => {
    setPerfil(ex.perfil)
    try { rodar(await carregarExemplo(ambiente.modo, ex.arquivo), ex.perfil) } catch (e) { setEstado({ fase: 'erro', erro: e.message }) }
  }

  if (estado.fase === 'analisando') return <Loading>Analisando “{estado.nome}”…</Loading>
  if (estado.fase === 'pronto') return <Report rel={estado.rel} origem={estado.origem} onNovo={() => { setEstado({ fase: 'inicio' }); setFile(null) }} />

  return (
    <>
      <h1>Analisar trabalho individual</h1>
      <p className="muted">Envie um trabalho e escolha o tipo. O diagnóstico fica pronto em poucos segundos.</p>
      {estado.fase === 'erro' && <div className="alert err" role="alert"><b>Não foi possível analisar.</b> {estado.erro}</div>}
      <div className="card">
        <h3>1. Arquivo do aluno</h3>
        <Dropzone files={file ? [file] : []} onFiles={(fs) => setFile(fs[0])} />
      </div>
      <div className="card">
        <h3>2. Tipo de trabalho</h3>
        <div className="profiles" role="radiogroup" aria-label="Tipo de trabalho">
          {perfis.map((p) => (
            <label className="profile" key={p.id}>
              <input type="radio" name="perfil" value={p.id} checked={perfil === p.id} onChange={() => setPerfil(p.id)} />
              <b>{p.nome}</b>
              <span>{p.descricao}</span>
            </label>
          ))}
        </div>
      </div>
      <div className="row">
        <button className="btn" disabled={!file} onClick={() => rodar({ file })}>Analisar trabalho</button>
        <span className="muted small">Sem um arquivo à mão? Experimente um exemplo:</span>
        {EXEMPLOS.individual.map((ex) => <button key={ex.arquivo} className="btn secondary" onClick={() => exemplo(ex)}>{ex.titulo}</button>)}
      </div>
    </>
  )
}
