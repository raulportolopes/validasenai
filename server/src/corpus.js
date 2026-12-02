/** Acervo local de referência (apostilas, trabalhos anteriores, gabaritos). */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

export class CorpusStore {
  constructor(dir) {
    this.dir = dir
    fs.mkdirSync(dir, { recursive: true })
  }
  list() {
    const out = []
    for (const f of fs.readdirSync(this.dir).filter((f) => f.endsWith('.json'))) {
      try {
        const data = JSON.parse(fs.readFileSync(path.join(this.dir, f), 'utf8'))
        for (const [i, s] of (Array.isArray(data) ? data : [data]).entries()) out.push({ id: s.id || `${f}#${i}`, arquivo: f, ...s })
      } catch { /* ignora arquivo inválido */ }
    }
    return out
  }
  add({ titulo, tipo = 'material de aula', url = null, texto }) {
    if (!titulo || !texto || texto.length < 50) throw new Error('Informe título e um texto com pelo menos 50 caracteres.')
    const id = crypto.randomUUID()
    fs.writeFileSync(path.join(this.dir, `${id}.json`), JSON.stringify({ id, titulo, tipo, url, texto, criadoEm: new Date().toISOString() }, null, 2))
    return { id, titulo, tipo, url, palavras: texto.split(/\s+/).length }
  }
  remove(id) {
    const f = path.join(this.dir, `${path.basename(id)}.json`)
    if (!fs.existsSync(f)) return false
    fs.unlinkSync(f)
    return true
  }
}
