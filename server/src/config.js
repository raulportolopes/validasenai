/**
 * Configuração via variáveis de ambiente (ver .env.example).
 * Tudo que depende de serviço externo é OPCIONAL: sem chave, o sistema
 * continua funcionando com as verificações locais.
 */
export const config = {
  port: Number(process.env.PORT || 3001),
  maxFileMb: Number(process.env.MAX_FILE_MB || 20),
  maxBatchFiles: Number(process.env.MAX_BATCH_FILES || 60),
  corpusDir: process.env.CORPUS_DIR || new URL('../data/corpus/', import.meta.url).pathname,
  // Busca web (plágio) — integração externa
  braveApiKey: process.env.BRAVE_SEARCH_API_KEY || '',
  webMaxQueries: Number(process.env.WEB_MAX_QUERIES || 8),
  // Revisor de IA externo (segunda opinião) — integração externa, provedor-agnóstica
  llmReviewerUrl: process.env.LLM_REVIEWER_URL || '',
  llmReviewerToken: process.env.LLM_REVIEWER_TOKEN || '',
}
