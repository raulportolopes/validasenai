import { useEffect, useId, useRef, useState } from 'react'

export const STATUS_LABEL = {
  conforme: 'Conforme', parcial: 'Parcial', nao_conforme: 'Não conforme', nao_verificavel: 'Não verificável',
  ok: 'Esperado', atencao: 'Atenção', alta: 'Alta semelhança',
  baixo: 'Baixo', moderado: 'Moderado', elevado: 'Elevado', inconclusivo: 'Inconclusivo',
  ativo: 'Ativo', nao_configurado: 'Requer integração', indisponivel: 'Indisponível neste modo', vazio: 'Vazio', erro: 'Erro',
}
const STATUS_ICON = { conforme: '✓', parcial: '!', nao_conforme: '✕', nao_verificavel: '?' }
export const CONFIANCA = {
  exata: { txt: 'medição exata', dica: 'Valor lido diretamente das configurações do arquivo.' },
  estimada: { txt: 'estimado', dica: 'Medido pela posição do texto na página (PDF). Pode variar alguns milímetros.' },
  heuristica: { txt: 'heurístico', dica: 'Identificado por padrões do texto. Confira no arquivo em caso de dúvida.' },
}

export function Badge({ status, children }) {
  return <span className={`badge ${status}`}>{children || STATUS_LABEL[status] || status}</span>
}

export function StatusIcon({ status }) {
  return <span className={`icon ${status}`} aria-label={STATUS_LABEL[status]}>{STATUS_ICON[status]}</span>
}

/** Dica curta acessível (abre ao passar o mouse, focar ou tocar). */
export function Tip({ children, fonte, label = 'O que é isto?' }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc) }
  }, [open])
  return (
    <span className="tip no-print" ref={ref} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button type="button" aria-label={label} aria-describedby={open ? id : undefined} onClick={() => setOpen((o) => !o)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}>?</button>
      {open && <span role="tooltip" id={id}>{children}{fonte && <em>{fonte}</em>}</span>}
    </span>
  )
}

export function ScoreRing({ value, size = 84, label }) {
  const r = size / 2 - 8
  const c = 2 * Math.PI * r
  const v = value == null ? 0 : value
  const color = value == null ? '#9aa3af' : v >= 85 ? 'var(--ok)' : v >= 60 ? 'var(--warn)' : 'var(--bad)'
  return (
    <svg className="ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label || `${value ?? '—'} de 100`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e8eef7" strokeWidth="8" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="8" strokeLinecap="round"
        strokeDasharray={`${(v / 100) * c} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      <text x="50%" y="52%" textAnchor="middle" dominantBaseline="middle" fontFamily="var(--serif)" fontSize={size * 0.3} fill="var(--navy)">{value ?? '—'}</text>
    </svg>
  )
}

export function Bar({ value, color }) {
  const v = Math.max(0, Math.min(100, value ?? 0))
  const c = color || (v >= 85 ? 'var(--ok)' : v >= 60 ? 'var(--warn)' : 'var(--bad)')
  return <span className="bar" aria-hidden="true"><i style={{ width: `${v}%`, background: c }} /></span>
}

export function Dropzone({ multiple, onFiles, files, accept = '.pdf,.docx,.txt' }) {
  const [over, setOver] = useState(false)
  const input = useRef(null)
  return (
    <div>
      <div
        className={`drop ${over ? 'over' : ''}`}
        role="button"
        tabIndex={0}
        onClick={() => input.current?.click()}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), input.current?.click())}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); onFiles([...e.dataTransfer.files]) }}
      >
        <strong>{multiple ? 'Arraste os trabalhos da turma para cá' : 'Arraste o trabalho para cá'}</strong>
        <span className="muted">ou clique para escolher {multiple ? 'os arquivos' : 'o arquivo'} · PDF ou DOCX</span>
        <input ref={input} type="file" hidden multiple={multiple} accept={accept} onChange={(e) => { onFiles([...e.target.files]); e.target.value = '' }} />
      </div>
      {files?.length > 0 && (
        <ul className="filelist">
          {files.map((f) => <li key={f.name + f.size}><span>{f.name}</span><span className="muted small">{(f.size / 1024).toFixed(0)} KB</span></li>)}
        </ul>
      )}
    </div>
  )
}

export function Loading({ children }) {
  return (
    <div className="card" aria-live="polite">
      <p><b>{children}</b></p>
      <div className="progress"><i /></div>
      <p className="muted small" style={{ marginTop: 10 }}>Os arquivos são lidos e analisados sem serem armazenados.</p>
    </div>
  )
}

export async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); return true } catch { return false }
}
