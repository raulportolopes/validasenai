"""
Gera documentos de exemplo para testar o ValidaSENAI.

  python3 samples/gerar_exemplos.py

Saída em samples/out/ (e cópia para web/public/exemplos/):
  - tcc_conforme.docx / .pdf        -> monografia seguindo o Manual SENAI-SP
  - trabalho_com_problemas.docx/.pdf -> vários problemas de formatação, citação e referências
  - turma/aluno_*.docx              -> 5 trabalhos do mesmo tema (há cópia entre dois alunos)

Requer: python-docx. Para os PDFs, LibreOffice (soffice) no PATH.
"""
import os
import shutil
import subprocess
from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt

BASE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(BASE, "out")
WEB = os.path.join(BASE, "..", "web", "public", "exemplos")


# ----------------------------------------------------------------- utilidades
def novo_doc(fonte="Arial", tamanho=12, entrelinha=1.5, margens=(3, 3, 2, 2)):
    doc = Document()
    st = doc.styles["Normal"]
    st.font.name = fonte
    st.element.rPr.rFonts.set(qn("w:ascii"), fonte)
    st.element.rPr.rFonts.set(qn("w:hAnsi"), fonte)
    st.font.size = Pt(tamanho)
    pf = st.paragraph_format
    pf.line_spacing = entrelinha
    pf.space_after = Pt(0)
    pf.space_before = Pt(0)
    s = doc.sections[0]
    s.page_width, s.page_height = Cm(21), Cm(29.7)
    s.top_margin, s.left_margin, s.bottom_margin, s.right_margin = [Cm(x) for x in margens]
    return doc


def par(doc, texto, align="justify", recuo=1.25, bold=False, italic=False, size=None, entrelinha=None, esquerda=None, espaco_antes=0):
    p = doc.add_paragraph()
    r = p.add_run(texto)
    r.bold, r.italic = bold, italic
    if size:
        r.font.size = Pt(size)
    p.alignment = {"justify": WD_ALIGN_PARAGRAPH.JUSTIFY, "center": WD_ALIGN_PARAGRAPH.CENTER,
                   "left": WD_ALIGN_PARAGRAPH.LEFT, "right": WD_ALIGN_PARAGRAPH.RIGHT}[align]
    if recuo:
        p.paragraph_format.first_line_indent = Cm(recuo)
    if esquerda:
        p.paragraph_format.left_indent = Cm(esquerda)
    if entrelinha:
        p.paragraph_format.line_spacing = entrelinha
    if espaco_antes:
        p.paragraph_format.space_before = Pt(espaco_antes)
    return p


def titulo(doc, texto, nivel=1, align="left", nova_pagina=False):
    if nova_pagina:
        doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)
    p = par(doc, texto, align=align, recuo=0, bold=nivel <= 3, italic=nivel in (3, 4), espaco_antes=18)
    p.paragraph_format.space_after = Pt(18)
    return p


def branco(doc, n=1):
    for _ in range(n):
        doc.add_paragraph()


def quebra(doc):
    doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)


def numero_pagina(section, align=WD_ALIGN_PARAGRAPH.RIGHT, rodape=False):
    hdr = section.footer if rodape else section.header
    hdr.is_linked_to_previous = False
    p = hdr.paragraphs[0]
    p.alignment = align
    run = p.add_run()
    for tipo, txt in (("begin", None), (None, "PAGE"), ("end", None)):
        if tipo:
            el = OxmlElement("w:fldChar")
            el.set(qn("w:fldCharType"), tipo)
        else:
            el = OxmlElement("w:instrText")
            el.set(qn("xml:space"), "preserve")
            el.text = txt
        run._r.append(el)
    run.font.size = Pt(10)


def para_pdf(caminho, destino):
    soffice = shutil.which("soffice")
    if not soffice:
        print("  (LibreOffice não encontrado: PDF não gerado)")
        return
    subprocess.run([soffice, "--headless", "--convert-to", "pdf", "--outdir", destino, caminho],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


# ------------------------------------------------------------------- conteúdo
RESUMO = (
    "Este trabalho apresenta o desenvolvimento de um protótipo de monitoramento de vibração para motores "
    "elétricos de indução utilizados na linha de usinagem de uma indústria metalúrgica de pequeno porte. O "
    "objetivo foi verificar se sensores de baixo custo, conectados a um microcontrolador com comunicação sem fio, "
    "conseguem antecipar falhas mecânicas com antecedência suficiente para o planejamento da manutenção. A "
    "metodologia combinou pesquisa bibliográfica sobre manutenção preditiva e análise de vibração com um estudo de "
    "caso realizado durante doze semanas em três motores de 7,5 kW. Os dados de aceleração foram coletados a cada "
    "cinco minutos, armazenados em um servidor local e comparados com os registros de manutenção corretiva do "
    "mesmo período. Os resultados indicaram aumento consistente da amplitude de vibração entre seis e nove dias "
    "antes das duas falhas de rolamento registradas, e o custo total do protótipo ficou abaixo de 4% do valor de um "
    "sistema comercial equivalente. Conclui-se que a solução é tecnicamente viável para empresas de pequeno porte, "
    "desde que acompanhada de procedimentos claros de calibração e de capacitação da equipe de manutenção."
)

INTRO = [
    "A manutenção industrial passou por transformações importantes nas últimas décadas. Se antes a principal "
    "estratégia era corrigir as máquinas após a quebra, hoje as empresas buscam antecipar as falhas para reduzir "
    "paradas não programadas e custos com peças e horas extras. Segundo Kardec e Nascif (2009), a manutenção "
    "preditiva é a atuação realizada com base na modificação de parâmetros de condição ou desempenho, cujo "
    "acompanhamento obedece a uma sistemática.",
    "Na empresa estudada, localizada no interior de São Paulo, os motores elétricos da linha de usinagem "
    "respondem por 38% das ordens de manutenção corretiva registradas em 2023. Cada parada não planejada "
    "interrompe em média quatro horas de produção, o que motivou a busca por uma alternativa de monitoramento "
    "contínuo compatível com o orçamento de uma empresa de pequeno porte.",
    "O objetivo geral deste trabalho é desenvolver e avaliar um protótipo de monitoramento de vibração de baixo "
    "custo para motores de indução. Como objetivos específicos, pretende-se: levantar os principais modos de "
    "falha desses motores; montar o protótipo com sensores acelerômetros e um microcontrolador; e comparar os "
    "dados coletados com o histórico de manutenção do período.",
]

FUND = [
    "Entre as técnicas preditivas, a análise de vibração se destaca no acompanhamento de máquinas rotativas, "
    "já que a maioria dos defeitos mecânicos modifica o comportamento vibratório bem antes da quebra. Para "
    "Nepomuceno (1989), o acompanhamento periódico da vibração permite identificar desbalanceamento, "
    "desalinhamento, folgas e defeitos em rolamentos ainda em estágio inicial.",
    "Os rolamentos merecem atenção especial. De acordo com a Associação Brasileira de Manutenção e Gestão de "
    "Ativos (ABRAMAN), as falhas em rolamentos estão entre as causas mais frequentes de parada de motores "
    "elétricos (ABRAMAN, 2021). Esses defeitos geram frequências características que podem ser detectadas por "
    "acelerômetros fixados próximos aos mancais.",
    "Com a popularização da Internet das Coisas (IoT), sensores e microcontroladores de baixo custo passaram a "
    "permitir o monitoramento contínuo de equipamentos. Para Almeida (2019, p. 45), “a redução do custo dos "
    "sensores tornou a manutenção preditiva acessível a empresas que antes dependiam apenas de inspeções "
    "manuais”. Essa mudança é especialmente relevante para pequenas e médias indústrias.",
]

METODO = [
    "A pesquisa caracteriza-se como aplicada, de abordagem quantitativa, e foi desenvolvida na forma de estudo de "
    "caso. O protótipo utilizou três acelerômetros MEMS de três eixos, um microcontrolador com conexão Wi-Fi e um "
    "servidor local para armazenamento dos dados. A taxa de amostragem foi de 1 kHz, com janelas de dez segundos "
    "registradas a cada cinco minutos.",
    "Os sensores foram fixados com base magnética sobre os mancais dianteiros de três motores de 7,5 kW, durante "
    "doze semanas de operação normal. Paralelamente, a equipe de manutenção registrou todas as intervenções "
    "realizadas nos equipamentos, o que permitiu comparar os dados de vibração com o histórico real de falhas.",
]

RESULT = [
    "Ao longo do período foram coletadas aproximadamente 72 mil janelas de medição. Em duas ocasiões, a amplitude "
    "eficaz de vibração ultrapassou o limite de alerta definido com base na norma ISO 10816-3, seis e nove dias "
    "antes das falhas de rolamento registradas pela equipe de manutenção.",
    "O custo do protótipo foi de R$ 1.180,00 por motor monitorado, valor inferior a 4% do orçamento recebido "
    "para um sistema comercial equivalente. Os técnicos relataram facilidade na leitura do painel, mas apontaram a "
    "necessidade de recalibrar os sensores após a troca de rolamentos.",
]

CONCL = [
    "O estudo mostrou que um sistema de monitoramento de vibração de baixo custo é capaz de antecipar falhas de "
    "rolamento em motores de indução com antecedência suficiente para o planejamento da manutenção. Os objetivos "
    "propostos foram atingidos, e a empresa decidiu ampliar o monitoramento para outros cinco motores da linha.",
    "Como trabalhos futuros, recomenda-se incluir a análise espectral automática dos sinais e avaliar o uso de "
    "baterias para eliminar o cabeamento de alimentação dos sensores.",
]

REFS_OK = [
    "ABRAMAN. Documento nacional: a situação da manutenção no Brasil. Rio de Janeiro: ABRAMAN, 2021.",
    "ALMEIDA, Paulo Samuel de. Manutenção preditiva com IoT: monitoramento de máquinas na indústria 4.0. São Paulo: Érica, 2019.",
    "KARDEC, Alan; NASCIF, Júlio. Manutenção: função estratégica. 3. ed. Rio de Janeiro: Qualitymark, 2009.",
    "NEPOMUCENO, Lauro Xavier. Técnicas de manutenção preditiva. São Paulo: Edgard Blücher, 1989. v. 1.",
    "SENAI. Departamento Regional de São Paulo. Manual de normalização de trabalhos acadêmicos. São Paulo: SENAI-SP, 2023. Disponível em: https://www.sp.senai.br. Acesso em: 10 mar. 2024.",
]


def gerar_tcc_conforme():
    doc = novo_doc()
    # Capa
    for t in ["FACULDADE SENAI SÃO PAULO", "CURSO SUPERIOR DE TECNOLOGIA EM MANUTENÇÃO INDUSTRIAL", "", "", "MARIANA COSTA RIBEIRO"]:
        par(doc, t, align="center", recuo=0, bold=True)
    branco(doc, 6)
    par(doc, "MONITORAMENTO DE VIBRAÇÃO DE BAIXO CUSTO PARA MANUTENÇÃO PREDITIVA DE MOTORES ELÉTRICOS", align="center", recuo=0, bold=True)
    branco(doc, 8)
    par(doc, "SÃO PAULO", align="center", recuo=0, bold=True)
    par(doc, "2024", align="center", recuo=0, bold=True)
    quebra(doc)
    # Folha de rosto
    par(doc, "MARIANA COSTA RIBEIRO", align="center", recuo=0, bold=True)
    branco(doc, 5)
    par(doc, "MONITORAMENTO DE VIBRAÇÃO DE BAIXO CUSTO PARA MANUTENÇÃO PREDITIVA DE MOTORES ELÉTRICOS", align="center", recuo=0, bold=True)
    branco(doc, 3)
    par(doc, "Trabalho de conclusão de curso apresentado à Faculdade SENAI São Paulo como requisito parcial para obtenção do título de Tecnólogo em Manutenção Industrial.", align="justify", recuo=0, entrelinha=1.0, esquerda=8)
    branco(doc)
    par(doc, "Orientador: Prof. Me. Ricardo Alves", align="left", recuo=0, esquerda=8)
    branco(doc, 6)
    par(doc, "SÃO PAULO", align="center", recuo=0, bold=True)
    par(doc, "2024", align="center", recuo=0, bold=True)
    quebra(doc)
    # Folha de aprovação
    par(doc, "MARIANA COSTA RIBEIRO", align="center", recuo=0, bold=True)
    par(doc, "Trabalho aprovado em 28 de novembro de 2024.", align="left", recuo=0)
    par(doc, "BANCA EXAMINADORA", align="center", recuo=0, bold=True)
    par(doc, "Prof. Me. Ricardo Alves – Faculdade SENAI São Paulo", align="center", recuo=0)
    par(doc, "Profa. Dra. Helena Souza – Faculdade SENAI São Paulo", align="center", recuo=0)
    quebra(doc)
    # Resumo
    titulo(doc, "RESUMO", align="center")
    par(doc, RESUMO, recuo=0, entrelinha=1.0)
    branco(doc)
    par(doc, "Palavras-chave: manutenção preditiva; análise de vibração; motores elétricos; internet das coisas.", recuo=0, entrelinha=1.0)
    quebra(doc)
    titulo(doc, "ABSTRACT", align="center")
    par(doc, "This work presents the development of a low-cost vibration monitoring prototype for induction motors used in the machining line of a small metallurgical company. The study combined a literature review with a twelve-week case study in three 7.5 kW motors. Results showed a consistent increase in vibration amplitude six to nine days before the two bearing failures recorded, at less than 4% of the cost of an equivalent commercial system.", recuo=0, entrelinha=1.0)
    branco(doc)
    par(doc, "Keywords: predictive maintenance; vibration analysis; electric motors; internet of things.", recuo=0, entrelinha=1.0)
    quebra(doc)
    titulo(doc, "SUMÁRIO", align="center")
    for linha in ["1 INTRODUÇÃO ........................................................ 6", "2 FUNDAMENTAÇÃO TEÓRICA ...................................... 7",
                  "2.1 Análise de vibração ............................................. 7", "3 METODOLOGIA ..................................................... 8",
                  "4 RESULTADOS E DISCUSSÃO .................................... 9", "5 CONSIDERAÇÕES FINAIS ......................................... 10", "REFERÊNCIAS ....................................................... 11"]:
        par(doc, linha, align="left", recuo=0)
    # Elementos textuais em nova seção (numeração visível a partir daqui)
    sec = doc.add_section(WD_SECTION.NEW_PAGE)
    doc.sections[0].header.is_linked_to_previous = False
    numero_pagina(sec)
    pg = OxmlElement("w:pgNumType")
    pg.set(qn("w:start"), "6")  # contagem a partir da folha de rosto: capa não conta
    sec._sectPr.append(pg)
    titulo(doc, "1 INTRODUÇÃO")
    for t in INTRO:
        par(doc, t)
    titulo(doc, "2 FUNDAMENTAÇÃO TEÓRICA", nova_pagina=True)
    par(doc, "Esta seção apresenta os conceitos que sustentam o desenvolvimento do protótipo.")
    titulo(doc, "2.1 Análise de vibração", nivel=2)
    for t in FUND:
        par(doc, t)
    par(doc, "Figura 1 – Posição dos sensores no mancal do motor.", align="center", recuo=0, size=10, entrelinha=1.0)
    par(doc, "[imagem]", align="center", recuo=0)
    par(doc, "Fonte: Elaborada pela autora (2024).", align="center", recuo=0, size=10, entrelinha=1.0)
    titulo(doc, "3 METODOLOGIA", nova_pagina=True)
    for t in METODO:
        par(doc, t)
    titulo(doc, "4 RESULTADOS E DISCUSSÃO", nova_pagina=True)
    for t in RESULT:
        par(doc, t)
    titulo(doc, "5 CONSIDERAÇÕES FINAIS", nova_pagina=True)
    for t in CONCL:
        par(doc, t)
    titulo(doc, "REFERÊNCIAS", align="center", nova_pagina=True)
    for r in REFS_OK:
        par(doc, r, align="left", recuo=0, entrelinha=1.0)
        doc.add_paragraph().paragraph_format.line_spacing = 1.0
    caminho = os.path.join(OUT, "tcc_conforme.docx")
    doc.save(caminho)
    return caminho


IA_PARAGRAFOS = [
    "No cenário atual, a manutenção preditiva desempenha um papel fundamental na competitividade das indústrias. Além disso, "
    "é importante destacar que a adoção de tecnologias inovadoras permite otimizar processos, reduzir custos e aumentar a eficiência. "
    "Dessa forma, as empresas conseguem fomentar uma cultura de melhoria contínua, garantindo resultados robustos e sustentáveis.",
    "Nesse sentido, vale ressaltar que a Internet das Coisas oferece uma ampla gama de possibilidades para o monitoramento de ativos. "
    "Além disso, a integração entre sensores, plataformas e análise de dados promove uma abordagem abrangente e estratégica. "
    "Dessa forma, torna-se possível potencializar a tomada de decisão, contribuindo para a confiabilidade e a segurança das operações.",
    "Ademais, a capacitação das equipes desempenha um papel crucial nesse processo de transformação. É fundamental que os profissionais "
    "compreendam não apenas as ferramentas, mas também os conceitos, os métodos e os indicadores envolvidos. Nesse contexto, a gestão "
    "do conhecimento torna-se um diferencial significativo, promovendo inovação, eficiência e qualidade.",
    "Em suma, a manutenção preditiva representa uma jornada de transformação digital para a indústria. Por fim, cabe destacar que os "
    "benefícios vão além da redução de custos, abrangendo segurança, sustentabilidade e competitividade, em um mercado em constante evolução.",
]

APOSTILA_COPIADA = (
    "A análise de vibração é uma das técnicas mais utilizadas na manutenção preditiva de máquinas rotativas, porque grande parte dos "
    "defeitos mecânicos altera o padrão de vibração antes de provocar a falha. O acompanhamento periódico permite identificar "
    "desbalanceamento, desalinhamento, folgas mecânicas e defeitos em rolamentos ainda em estágio inicial, o que dá à equipe tempo "
    "para planejar a intervenção sem interromper a produção."
)


def gerar_trabalho_com_problemas():
    doc = novo_doc(fonte="Times New Roman", tamanho=12, entrelinha=1.0, margens=(2.5, 2.5, 2.5, 2.5))
    par(doc, "Escola SENAI - Manutenção Industrial", align="center", recuo=0)
    par(doc, "Aluno: João Pedro Lima", align="center", recuo=0)
    par(doc, "Manutenção preditiva na indústria 4.0", align="center", recuo=0, bold=True)
    par(doc, "2024", align="center", recuo=0)
    branco(doc)
    titulo(doc, "1. Introdução")
    par(doc, "A manutenção das máquinas é muito importante para a industria. Segundo Kardec (2009) a manutenção preditiva acompanha a condição dos equipamentos. Neste trabalho vou falar sobre manutenção preditiva e IoT, que é usada pelo CLP e pelo SCADA em muitas fabricas.", recuo=0, align="left")
    for t in IA_PARAGRAFOS[:2]:
        par(doc, t, recuo=0, align="left")
    titulo(doc, "2 - DESENVOLVIMENTO")
    par(doc, APOSTILA_COPIADA, recuo=0, align="left")
    par(doc, "Para alguns autores \"a redução do custo dos sensores tornou a manutenção preditiva acessível a empresas que antes dependiam apenas de inspeções manuais\" (Almeida, 2019).", recuo=0, align="left")
    for t in IA_PARAGRAFOS[2:]:
        par(doc, t, recuo=0, align="left")
    par(doc, "Figura 1: sensor de vibração", align="center", recuo=0)
    par(doc, "Na empresa onde trabalho observei que os motores param bastante, principalmente por causa de rolamento (Souza, 2020).", recuo=0, align="left")
    titulo(doc, "3. Conclusão")
    par(doc, "Concluo que a manutenção preditiva é boa para as empresas porque evita paradas e da para planejar melhor. Precisa investir em sensores e treinamento.", recuo=0, align="left")
    titulo(doc, "Referências bibliográficas")
    for r in [
        "Kardec, Alan. Manutenção: função estratégica. Qualitymark, 2009.",
        "https://www.manutencaoemfoco.com.br/manutencao-preditiva/",
        "ALMEIDA, P. S. Manutenção preditiva com IoT. São Paulo: Érica.",
    ]:
        par(doc, r, align="justify", recuo=0)
    caminho = os.path.join(OUT, "trabalho_com_problemas.docx")
    doc.save(caminho)
    return caminho


# -------------------------------------------------------------- turma (lote)
ENUNCIADO = (
    "Atividade 3 – Segurança do trabalho na indústria. Elabore um texto dissertativo sobre a importância do uso correto "
    "dos equipamentos de proteção individual no ambiente industrial, apresentando a legislação aplicável e exemplos práticos."
)
BLOCO_COMPARTILHADO = (
    "Os equipamentos de proteção individual são a última barreira entre o trabalhador e o risco, por isso devem ser usados mesmo "
    "quando existem proteções coletivas instaladas. A Norma Regulamentadora 6 determina que a empresa forneça gratuitamente o "
    "equipamento adequado ao risco, em perfeito estado de conservação, e que treine o trabalhador sobre o uso, a guarda e a "
    "conservação. Ao empregado cabe usar o equipamento apenas para a finalidade a que se destina, responsabilizar-se pela sua "
    "guarda e comunicar qualquer alteração que o torne impróprio para uso. Na prática, observamos que muitos acidentes acontecem "
    "justamente nas tarefas rápidas, quando o operador acredita que não vale a pena colocar os óculos ou as luvas por poucos minutos."
)
MODELO_PROFESSOR = (
    "Neste tópico, descreva um exemplo prático de uso de equipamento de proteção individual observado na empresa, "
    "no estágio ou na escola, indicando o risco envolvido e a norma regulamentadora aplicável."
)
TEXTOS_ALUNOS = {
    "aluno_ana_souza": [
        BLOCO_COMPARTILHADO,
        "No setor de estamparia onde faço estágio, a troca de matrizes exige luvas de vaqueta e calçado com biqueira, porque as peças "
        "pesam mais de 20 kg. Em 2023 houve dois afastamentos por esmagamento de dedos, ambos em trocas feitas sem luva. Depois de uma "
        "campanha de diálogo diário de segurança, o setor completou 240 dias sem acidentes com afastamento.",
        "Conclui-se que o equipamento de proteção só cumpre seu papel quando a empresa fiscaliza, o trabalhador entende o risco e a "
        "liderança dá o exemplo no chão de fábrica.",
    ],
    "aluno_bruno_lima": [
        BLOCO_COMPARTILHADO,
        "Na oficina de soldagem da escola, o uso de máscara com filtro de escurecimento automático reduziu as queixas de irritação nos "
        "olhos. O instrutor exige também avental de raspa e perneiras, e confere o certificado de aprovação de cada equipamento antes do início da aula.",
        "Portanto, o equipamento de proteção só cumpre seu papel quando a empresa fiscaliza, o trabalhador entende o risco e a liderança dá o exemplo no chão de fábrica.",
    ],
    "aluno_carla_mendes": [
        "A Norma Regulamentadora 6 estabelece obrigações tanto para o empregador quanto para o empregado. A empresa precisa fornecer sem "
        "custo o equipamento certo para cada risco, mantê-lo em boas condições e orientar o trabalhador sobre como usar e guardar. Já o "
        "trabalhador deve utilizar o equipamento somente para sua finalidade e avisar quando houver dano.",
        "Em uma visita técnica a uma fábrica de embalagens, percebi que os protetores auriculares tipo concha eram usados por todos na "
        "área das extrusoras, onde o ruído passa de 90 dB. A técnica de segurança explicou que as audiometrias anuais mostraram redução "
        "das perdas auditivas depois que o protetor de inserção foi substituído pelo modelo concha.",
        "Assim, a escolha correta do equipamento depende da avaliação do risco e do conforto do trabalhador.",
    ],
    "aluno_diego_rocha": [
        "Trabalho há três anos como auxiliar de manutenção em uma usina de açúcar. Durante a entressafra fazemos a revisão das moendas, "
        "serviço em que é obrigatório o uso de cinto paraquedista, capacete com jugular e luvas anticorte. No começo eu achava o cinto "
        "desconfortável, mas depois de ver um colega escorregar da plataforma e ficar pendurado sem se machucar, mudei de opinião.",
        "A NR 35, sobre trabalho em altura, complementa a NR 6 ao exigir análise de risco e permissão de trabalho antes de qualquer "
        "atividade acima de dois metros. Na usina, o técnico de segurança só libera a tarefa após conferir os pontos de ancoragem.",
        "Por isso acredito que o treinamento prático, com exemplos reais, convence mais do que qualquer cartaz.",
    ],
    "aluno_elisa_prado": [
        "Equipamentos de proteção individual não eliminam o risco, apenas reduzem as consequências de um acidente. Por isso a hierarquia "
        "de controles recomenda primeiro eliminar o perigo, depois adotar proteções coletivas e medidas administrativas, deixando o "
        "equipamento individual como complemento.",
        "Em uma indústria química da região, a troca do solvente por um produto à base de água eliminou a necessidade de respiradores com "
        "filtro químico em uma das linhas. A medida custou menos do que a compra anual de filtros e melhorou o conforto térmico dos operadores.",
        "A NR 35, sobre trabalho em altura, complementa a NR 6 ao exigir análise de risco e permissão de trabalho antes de qualquer "
        "atividade acima de dois metros. Na fábrica, o técnico de segurança só libera a tarefa após conferir os pontos de ancoragem. Desse modo, discutir equipamentos de proteção exige também discutir como reduzir os riscos na origem. "
        "Por isso acredito que o treinamento prático, com exemplos reais, convence mais do que qualquer cartaz.",
    ],
}


def gerar_turma():
    pasta = os.path.join(OUT, "turma")
    os.makedirs(pasta, exist_ok=True)
    caminhos = []
    for nome, pars in TEXTOS_ALUNOS.items():
        doc = novo_doc()
        par(doc, ENUNCIADO, recuo=0, size=10, entrelinha=1.0)
        par(doc, nome.replace("aluno_", "").replace("_", " ").title(), align="left", recuo=0, bold=True)
        titulo(doc, "1 INTRODUÇÃO")
        par(doc, pars[0])
        titulo(doc, "2 DESENVOLVIMENTO")
        par(doc, MODELO_PROFESSOR)
        par(doc, pars[1])
        titulo(doc, "3 CONCLUSÃO")
        par(doc, pars[2])
        titulo(doc, "REFERÊNCIAS", align="center")
        par(doc, "BRASIL. Ministério do Trabalho e Emprego. NR 6: equipamento de proteção individual. Brasília, DF: MTE, 2022.", align="left", recuo=0, entrelinha=1.0)
        c = os.path.join(pasta, f"{nome}.docx")
        doc.save(c)
        caminhos.append(c)
    return caminhos


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    a = gerar_tcc_conforme()
    b = gerar_trabalho_com_problemas()
    turma = gerar_turma()
    for c in (a, b):
        para_pdf(c, OUT)
    os.makedirs(os.path.join(WEB, "turma"), exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith((".docx", ".pdf")):
            shutil.copy(os.path.join(OUT, f), os.path.join(WEB, f))
    for c in turma:
        shutil.copy(c, os.path.join(WEB, "turma", os.path.basename(c)))
    print("Exemplos gerados em", OUT)
