import { useEffect, useState } from 'react'
import { detectMode } from './lib/engine.js'
import { Badge } from './components/ui.jsx'
import Home from './pages/Home.jsx'
import Individual from './pages/Individual.jsx'
import Turma from './pages/Turma.jsx'
import Acervo from './pages/Acervo.jsx'
import Criterios from './pages/Criterios.jsx'

// Rotas simples por hash (#individual, #turma...), sem dependências extras
const ROUTES = {
  inicio: { label: 'Início', C: Home },
  individual: { label: 'Trabalho individual', C: Individual },
  turma: { label: 'Comparar turma', C: Turma },
  acervo: { label: 'Acervo de fontes', C: Acervo },
  criterios: { label: 'Critérios', C: Criterios },
}
const current = () => (ROUTES[location.hash.slice(1)] ? location.hash.slice(1) : 'inicio')

export default function App() {
  const [route, setRoute] = useState(current)
  const [ambiente, setAmbiente] = useState(null)
  useEffect(() => {
    const on = () => { setRoute(current()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', on)
    detectMode().then(setAmbiente)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const { C } = ROUTES[route]
  const integ = ambiente?.saude?.integracoes
  return (
    <>
      <header className="topbar">
        <div className="wrap">
          <a className="brand" href="#inicio" aria-label="ValidaSENAI, início">
            <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
              <rect x="4" y="3" width="22" height="28" rx="3" fill="#fff" />
              <path d="M9 10h12M9 15h12M9 20h7" stroke="#13294b" strokeWidth="2" strokeLinecap="round" />
              <circle cx="24" cy="24" r="7" fill="#2e7d5b" stroke="#13294b" strokeWidth="2" />
              <path d="M21 24l2 2 4-4" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
            </svg>
            <span>ValidaSENAI<small>ABNT + Manual SENAI-SP</small></span>
          </a>
          <nav className="nav" aria-label="Principal">
            {Object.entries(ROUTES).map(([k, r]) => <a key={k} href={`#${k}`} aria-current={route === k ? 'page' : undefined}>{r.label}</a>)}
          </nav>
        </div>
      </header>
      <div className="modebar no-print">
        <div className="wrap">
          {!ambiente ? <span className="muted">Verificando ambiente…</span> : (
            <>
              <span><b>Processamento:</b> {ambiente.modo === 'servidor' ? 'servidor da escola' : 'neste navegador (nada é enviado)'}</span>
              <span>Regras ABNT/SENAI <Badge status="ativo">local</Badge></span>
              <span>Busca na web <Badge status={integ?.buscaWeb?.status} /></span>
              <span>Revisor de IA externo <Badge status={integ?.revisorIA?.status} /></span>
            </>
          )}
        </div>
      </div>
      <main>
        <div className="wrap">
          {ambiente ? <C ambiente={ambiente} /> : null}
        </div>
      </main>
      <footer className="site no-print">
        <div className="wrap">
          ValidaSENAI · referência: Manual de normalização de trabalhos acadêmicos — Ensino Superior SENAI-SP (mar. 2023) e normas ABNT NBR 14724, 6022, 6023, 6024, 6027, 6028 e 10520.
          Os indicadores são apoio à avaliação; a decisão final é sempre do professor.
        </div>
      </footer>
    </>
  )
}
