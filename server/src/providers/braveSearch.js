/**
 * Provedor de busca web para plágio — DEPENDE DE INTEGRAÇÃO EXTERNA.
 * Usa a Brave Search API (https://api.search.brave.com). Para cada frase
 * candidata, busca a frase exata e compara o trecho com o título/snippet
 * dos resultados. Sem BRAVE_SEARCH_API_KEY, fica "não configurado".
 */
import { matchAgainstSources } from '@validasenai/core/src/analysis/similarity.js'

export function braveSearchProvider({ apiKey, maxQueries = 8, fetchImpl = globalThis.fetch }) {
  return {
    id: 'web-brave',
    nome: 'Busca na web (Brave Search API)',
    tipo: 'web',
    status: apiKey ? 'ativo' : 'nao_configurado',
    observacao: apiKey ? `Consulta até ${maxQueries} frases por trabalho.` : 'Defina BRAVE_SEARCH_API_KEY no servidor para ativar a busca na internet.',
    async verificar(frases) {
      const hits = []
      for (const frase of frases.slice(0, maxQueries)) {
        const q = `"${frase.split(/\s+/).slice(0, 22).join(' ')}"`
        const url = `https://api.search.brave.com/res/v1/web/search?count=5&q=${encodeURIComponent(q)}`
        const res = await fetchImpl(url, { headers: { Accept: 'application/json', 'X-Subscription-Token': apiKey } })
        if (!res.ok) throw new Error(`Busca web respondeu ${res.status}`)
        const data = await res.json()
        const sources = (data.web?.results || []).map((r) => ({
          titulo: r.title, url: r.url, tipo: 'web',
          texto: [r.title, r.description, ...(r.extra_snippets || [])].join(' ').replace(/<[^>]+>/g, ''),
        }))
        hits.push(...matchAgainstSources([frase], sources, { k: 3, minSimilarity: 0.35 }))
      }
      return hits
    },
  }
}
