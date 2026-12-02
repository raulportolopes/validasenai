export default function Home() {
  return (
    <>
      <section className="hero">
        <h1>O que você quer analisar hoje?</h1>
        <p className="lead">Envie os trabalhos dos alunos e receba um diagnóstico de formatação (ABNT + Manual SENAI-SP), indícios de cópia e um plano de melhorias pronto para virar feedback.</p>
      </section>
      <div className="grid2" style={{ margin: '20px 0 28px' }}>
        <a className="choice" href="#individual">
          <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden="true"><rect x="9" y="5" width="30" height="38" rx="4" fill="#e8eef7" stroke="#13294b" strokeWidth="2" /><path d="M16 16h16M16 23h16M16 30h10" stroke="#13294b" strokeWidth="2" strokeLinecap="round" /></svg>
          <h2>Analisar trabalho individual</h2>
          <p className="muted">Um arquivo por vez. Mostra conformidade com as normas, trechos semelhantes a outras fontes, indicador de uso de IA e o que o aluno pode melhorar.</p>
          <span className="go">Começar →</span>
        </a>
        <a className="choice" href="#turma">
          <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden="true"><rect x="4" y="10" width="22" height="30" rx="3" fill="#e8eef7" stroke="#13294b" strokeWidth="2" /><rect x="22" y="6" width="22" height="30" rx="3" fill="#fff" stroke="#13294b" strokeWidth="2" /><path d="M27 15h12M27 21h12M27 27h8" stroke="#13294b" strokeWidth="2" strokeLinecap="round" /></svg>
          <h2>Comparar turma (mesmo tema)</h2>
          <p className="muted">Vários arquivos da mesma atividade. Gera a matriz de semelhança entre alunos, o ranking de pares e a comparação lado a lado.</p>
          <span className="go">Começar →</span>
        </a>
      </div>

      <div className="card">
        <h2>Como funciona</h2>
        <ol className="steps">
          <li><b>Envie o arquivo</b> em PDF ou DOCX e escolha o tipo de trabalho (TCC, artigo ou atividade de disciplina).</li>
          <li><b>O sistema confere</b> margens, fonte, espaçamento, paginação, estrutura, citações e referências, seguindo o Manual SENAI-SP.</li>
          <li><b>Você revisa</b> o diagnóstico, ajusta o que achar necessário e copia ou imprime o feedback para o aluno.</li>
        </ol>
      </div>

      <div className="card">
        <h2>O que roda localmente e o que depende de integração</h2>
        <div className="split-list">
          <div className="box">
            <h3>Processamento local (regras fixas, resultado reproduzível)</h3>
            <ul>
              <li>Leitura de PDF e DOCX</li>
              <li>Formatação: margens, fonte, entrelinha, recuo, alinhamento, paginação</li>
              <li>Estrutura, resumo, palavras-chave e numeração de seções</li>
              <li>Citações autor-data e cruzamento com as referências</li>
              <li>Comparação entre trabalhos da turma e com o acervo de fontes da escola</li>
              <li>Indicador de IA por sinais de estilo (heurística transparente)</li>
            </ul>
          </div>
          <div className="box">
            <h3>Depende de integração externa (opcional)</h3>
            <ul>
              <li>Busca de trechos na internet (API de buscador, com chave)</li>
              <li>Segunda opinião sobre uso de IA por um modelo de linguagem ou detector comercial</li>
              <li>Comparação semântica (paráfrases elaboradas), por modelos de embeddings</li>
            </ul>
            <p className="small muted" style={{ marginTop: 10 }}>Sem essas integrações, o sistema funciona normalmente e avisa no relatório o que não foi verificado.</p>
          </div>
        </div>
      </div>
    </>
  )
}
