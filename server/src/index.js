import { createApp } from './app.js'
import { config } from './config.js'

createApp(config).listen(config.port, () => {
  console.log(`ValidaSENAI API em http://localhost:${config.port}`)
  console.log(`  busca web: ${config.braveApiKey ? 'ativa' : 'não configurada (só acervo local)'}`)
  console.log(`  revisor de IA externo: ${config.llmReviewerUrl ? 'ativo' : 'não configurado (só heurística local)'}`)
})
