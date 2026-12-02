/**
 * Revisor de IA externo (opcional) — DEPENDE DE INTEGRAÇÃO EXTERNA.
 * Adaptador genérico: envia o texto para um serviço HTTP seu (que pode usar
 * qualquer modelo de linguagem ou detector comercial) e espera a resposta
 *   { "indicador": 0-100, "observacao": "texto explicativo" }
 * Sem LLM_REVIEWER_URL, a estimativa usa só a heurística local.
 */
export function llmReviewer({ url, token, fetchImpl = globalThis.fetch }) {
  if (!url) return null
  return async (texto) => {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ texto: texto.slice(0, 20000), idioma: 'pt-BR' }),
    })
    if (!res.ok) throw new Error(`Revisor externo respondeu ${res.status}`)
    const j = await res.json()
    return { indicador: Number(j.indicador), observacao: j.observacao || 'Segunda opinião do revisor externo.' }
  }
}
