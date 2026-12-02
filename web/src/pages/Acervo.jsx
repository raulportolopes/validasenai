import { useEffect, useState } from 'react'
import { acervoLocal, removerAcervoLocal, salvarAcervoLocal } from '../lib/engine.js'

export default function Acervo({ ambiente }) {
  const servidor = ambiente.modo === 'servidor'
  const [lista, setLista] = useState([])
  const [form, setForm] = useState({ titulo: '', tipo: 'material de aula', url: '', texto: '' })
  const [arquivo, setArquivo] = useState(null)
  const [msg, setMsg] = useState(null)

  const carregar = async () => {
    if (servidor) setLista(await (await fetch('api/acervo')).json())
    else setLista(acervoLocal().map((s) => ({ ...s, palavras: s.texto.split(/\s+/).length })))
  }
  useEffect(() => { carregar() }, [])

  const salvar = async (e) => {
    e.preventDefault()
    setMsg(null)
    try {
      if (servidor) {
        const fd = new FormData()
        Object.entries(form).forEach(([k, v]) => fd.append(k, v))
        if (arquivo) fd.append('arquivo', arquivo)
        const r = await fetch('api/acervo', { method: 'POST', body: fd })
        if (!r.ok) throw new Error((await r.json()).erro)
      } else {
        if (!form.titulo || form.texto.length < 50) throw new Error('Informe título e um texto com pelo menos 50 caracteres.')
        salvarAcervoLocal({ titulo: form.titulo, tipo: form.tipo, url: form.url || null, texto: form.texto })
      }
      setForm({ titulo: '', tipo: 'material de aula', url: '', texto: '' }); setArquivo(null)
      setMsg({ t: 'info', m: 'Fonte adicionada ao acervo.' })
      carregar()
    } catch (err) { setMsg({ t: 'err', m: err.message }) }
  }
  const remover = async (id) => {
    if (servidor) await fetch(`api/acervo/${encodeURIComponent(id)}`, { method: 'DELETE' })
    else removerAcervoLocal(id)
    carregar()
  }

  return (
    <>
      <h1>Acervo de fontes</h1>
      <p className="muted" style={{ maxWidth: '70ch' }}>Cadastre apostilas, materiais de aula, trabalhos de semestres anteriores e gabaritos. Na análise individual, cada frase do trabalho é comparada com este acervo, sem depender de internet.
        {!servidor && ' Neste modo, o acervo fica salvo apenas neste navegador.'}</p>
      <div className="grid2">
        <form className="card" onSubmit={salvar}>
          <h2>Adicionar fonte</h2>
          <div style={{ display: 'grid', gap: 12 }}>
            <label className="field">Título<input type="text" value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} placeholder="Apostila de Segurança do Trabalho – Unidade 1" /></label>
            <label className="field">Tipo
              <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
                <option>material de aula</option><option>trabalho anterior</option><option>gabarito</option><option>site</option><option>livro</option>
              </select>
            </label>
            <label className="field">Endereço (opcional)<input type="url" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://" /></label>
            <label className="field">Texto da fonte<textarea value={form.texto} onChange={(e) => setForm({ ...form, texto: e.target.value })} placeholder="Cole aqui o conteúdo" /></label>
            {servidor && <label className="field">ou envie um arquivo (PDF/DOCX)<input type="file" accept=".pdf,.docx,.txt" onChange={(e) => setArquivo(e.target.files[0])} /></label>}
            <button className="btn" type="submit">Salvar no acervo</button>
            {msg && <div className={`alert ${msg.t}`} role="status">{msg.m}</div>}
          </div>
        </form>
        <div className="card">
          <h2>Fontes cadastradas ({lista.length})</h2>
          {lista.length === 0 ? <p className="muted">Nenhuma fonte ainda.</p> : (
            <table className="plain stack">
              <thead><tr><th>Fonte</th><th>Tipo</th><th>Palavras</th><th /></tr></thead>
              <tbody>
                {lista.map((s) => (
                  <tr key={s.id}>
                    <td>{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.titulo}</a> : s.titulo}</td>
                    <td>{s.tipo}</td>
                    <td style={{ textAlign: 'right' }}>{s.palavras}</td>
                    <td>{!s.padrao && !String(s.id).includes('#') && <button className="btn ghost" onClick={() => remover(s.id)}>Remover</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  )
}
