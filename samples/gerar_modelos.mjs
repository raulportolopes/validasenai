/**
 * Pré-extrai os exemplos para JSON (web/public/exemplos/modelos/), usados pela
 * versão que roda só no navegador (ex.: prévia estática, sem servidor).
 */
import fs from 'node:fs'
import path from 'node:path'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { extractDocument } from '@validasenai/core'

const root = new URL('./out/', import.meta.url).pathname
const dest = new URL('../web/public/exemplos/modelos/', import.meta.url).pathname
fs.mkdirSync(dest, { recursive: true })
const files = [...fs.readdirSync(root).filter((f) => /\.(pdf|docx)$/.test(f)), ...fs.readdirSync(root + 'turma').map((f) => 'turma/' + f)]
for (const f of files) {
  const doc = await extractDocument(new Uint8Array(fs.readFileSync(root + f)), path.basename(f), { pdfjs })
  fs.writeFileSync(dest + path.basename(f) + '.json', JSON.stringify(doc))
}
console.log(`${files.length} modelos gerados em ${dest}`)
