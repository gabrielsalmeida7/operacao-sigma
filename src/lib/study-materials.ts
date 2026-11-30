// Referência: Catálogo de cursos e módulos do Sigma2.0 no Engineering Hub.
interface StudyMaterial {
  summary: string;
  sources: readonly (readonly [label: string, url: string])[];
}

export const STUDY_MATERIALS: Readonly<Record<string, StudyMaterial | undefined>> = {
  CS101: {
    summary: "Origamid JavaScript Completo ES6, 0103, 0201–0205 e 0208, conforme a seleção do Learning Path. CS50x Week 0 para abstração e pseudocódigo.",
    sources: [
      ["Origamid — JavaScript Completo ES6", "https://www.origamid.com/curso/javascript-completo-es6/"],
      ["Harvard CS50x — Week 0", "https://cs50.harvard.edu/x/weeks/0/"],
    ],
  },
  CS102: {
    summary: "Origamid JavaScript ES6, revisão seletiva do módulo 02, 0407 para iteração e 0601–0602, 0604 e 0606 para assincronismo e JSON. TypeScript para Iniciantes, seções 01 e 02.",
    sources: [
      ["Origamid — JavaScript Completo ES6", "https://www.origamid.com/curso/javascript-completo-es6/"],
      ["Origamid — TypeScript para Iniciantes", "https://www.origamid.com/curso/typescript-para-iniciantes/"],
    ],
  },
  CS103: {
    summary: "CS50P, semanas 0–3 e 5–6. Da semana 4, selecionar importação de módulos e bibliotecas pertinentes ao projeto.",
    sources: [
      ["Harvard CS50P", "https://cs50.harvard.edu/python/"],
    ],
  },
  CS104: {
    summary: "CS50x Weeks 2, 3 e 5, com arrays, busca, ordenação, complexidade, pilhas, filas, árvores e tabelas hash. Usar os conceitos nas linguagens da formação.",
    sources: [
      ["Arrays", "https://cs50.harvard.edu/x/weeks/2/"],
      ["Algoritmos", "https://cs50.harvard.edu/x/weeks/3/"],
      ["Estruturas", "https://cs50.harvard.edu/x/weeks/5/"],
    ],
  },
  CS105: {
    summary: "MIT Missing Semester, shell e depuração. Pro Git, registro de alterações no repositório.",
    sources: [
      ["MIT Missing Semester", "https://missing.csail.mit.edu/"],
      ["Pro Git", "https://git-scm.com/book/en/v2/Git-Basics-Recording-Changes-to-the-Repository"],
    ],
  },
  SE201: {
    summary: "CPRE Foundation, elicitação, documentação, validação e gestão.",
    sources: [
      ["IREB — Syllabus CPRE Foundation", "https://cpre.ireb.org/en/downloads-and-resources/downloads"],
    ],
  },
  SE202: {
    summary: "Scrum Guide, Product Goal e Product Backlog. Aplicar ao problema de busca e gestão de conhecimento.",
    sources: [
      ["Scrum Guide", "https://scrumguides.org/"],
    ],
  },
  SE203: {
    summary: "Scrum Guide, responsabilidades, eventos e artefatos. Software Engineering at Google, revisão de código.",
    sources: [
      ["Scrum Guide", "https://scrumguides.org/"],
      ["Software Engineering at Google", "https://abseil.io/resources/swe-book"],
    ],
  },
  SE204: {
    summary: "C4, contexto do sistema e containers. Modelar entidades e decisões de fronteira do projeto.",
    sources: [
      ["C4 Model", "https://c4model.com/"],
    ],
  },
  SE205: {
    summary: "C4, níveis de abstração e diagramas. Registrar uma decisão arquitetural com contexto, alternativas e consequências.",
    sources: [
      ["C4 Model", "https://c4model.com/"],
    ],
  },
  SE206: {
    summary: "CPRE, requisitos verificáveis e validação. Praticar a cadeia problema, objetivo, especificação, testes de aceitação e entrega.",
    sources: [
      ["CPRE", "https://cpre.ireb.org/en/downloads-and-resources/downloads"],
    ],
  },
  SWE301: {
    summary: "Node.js Learn, introdução e servidor HTTP. Prática com rotas, erros e contrato de API.",
    sources: [
      ["Node.js", "https://nodejs.org/learn/getting-started/introduction-to-nodejs"],
    ],
  },
  SWE302: {
    summary: "Tutorial PostgreSQL, tabelas, consultas, joins, agregações, chaves e transações.",
    sources: [
      ["PostgreSQL", "https://www.postgresql.org/docs/current/tutorial.html"],
    ],
  },
  SWE303: {
    summary: "React Quick Start, componentes, listas, eventos e estado. Implementar busca e estados de interface.",
    sources: [
      ["React", "https://react.dev/learn"],
    ],
  },
  SWE304: {
    summary: "C4, containers e componentes. Usar a arquitetura do Sigma Knowledge para estudar modularização e decisões de fronteira.",
    sources: [
      ["C4 Model", "https://c4model.com/"],
    ],
  },
  SWE305: {
    summary: "Software Engineering at Google, visão geral de testes. Playwright, primeiro teste e execução.",
    sources: [
      ["Software Engineering at Google", "https://abseil.io/resources/swe-book"],
      ["Playwright", "https://playwright.dev/docs/intro"],
    ],
  },
  AI601: {
    summary: "LLM Zoomcamp, introdução a aplicações com LLM. Praticar uma chamada de modelo e validar o formato de saída.",
    sources: [
      ["LLM Zoomcamp", "https://github.com/DataTalksClub/llm-zoomcamp"],
    ],
  },
  AI602: {
    summary: "LLM Zoomcamp, introdução e construção de contexto a partir de documentos. Testar efeitos de instruções, delimitação e exemplos.",
    sources: [
      ["LLM Zoomcamp", "https://github.com/DataTalksClub/llm-zoomcamp"],
    ],
  },
  AI603: {
    summary: "LLM Zoomcamp, introdução ao RAG, recuperação, busca vetorial e avaliação do retrieval.",
    sources: [
      ["LLM Zoomcamp", "https://github.com/DataTalksClub/llm-zoomcamp"],
    ],
  },
  AI604: {
    summary: "Hugging Face AI Agents Course, fundamentos e rotas de observação, ação e ferramentas.",
    sources: [
      ["Hugging Face", "https://huggingface.co/learn/agents-course/unit0/introduction"],
    ],
  },
  AI605: {
    summary: "Arquitetura oficial, hosts, clientes, servidores, ferramentas e recursos.",
    sources: [
      ["MCP", "https://modelcontextprotocol.io/docs/learn/architecture"],
    ],
  },
  AI606: {
    summary: "LLM Zoomcamp, avaliação de recuperação e monitoramento. Comparar relevância, fidelidade às fontes e custo.",
    sources: [
      ["LLM Zoomcamp", "https://github.com/DataTalksClub/llm-zoomcamp"],
    ],
  },
  OPS701: {
    summary: "Docker Learn, containers, imagens e Compose. MLOps Zoomcamp, implantação de modelos.",
    sources: [
      ["Docker", "https://docs.docker.com/learn/"],
      ["MLOps Zoomcamp", "https://datatalksclub.github.io/docs/courses/mlops-zoomcamp/"],
    ],
  },
  OPS702: {
    summary: "MLOps Zoomcamp, rastreamento de experimentos, orquestração, implantação, monitoramento e boas práticas.",
    sources: [
      ["MLOps Zoomcamp", "https://datatalksclub.github.io/docs/courses/mlops-zoomcamp/"],
    ],
  },
  OPS703: {
    summary: "C4, diagramas dinâmicos e de implantação. Comparar fluxo síncrono e assíncrono no AI Gateway.",
    sources: [
      ["C4 Model", "https://c4model.com/"],
    ],
  },
  OPS704: {
    summary: "MCP, arquitetura e fronteiras entre host e ferramentas. Discutir privilégio mínimo, aprovação de ações, dados sensíveis e trilha de auditoria.",
    sources: [
      ["MCP", "https://modelcontextprotocol.io/docs/learn/architecture"],
    ],
  },
  OPS705: {
    summary: "OpenTelemetry, traces, métricas e logs. MLOps Zoomcamp, monitoramento. Medir latência, falhas e custo por resposta.",
    sources: [
      ["OpenTelemetry", "https://opentelemetry.io/docs/concepts/signals/"],
      ["MLOps Zoomcamp", "https://datatalksclub.github.io/docs/courses/mlops-zoomcamp/"],
    ],
  },
  ML401: {
    summary: "Essence of Linear Algebra, vetores, transformações lineares, matrizes e produto escalar.",
    sources: [
      ["3Blue1Brown", "https://www.3blue1brown.com/?topic=linear-algebra"],
    ],
  },
  ML402: {
    summary: "ML Crash Course, classificação, métricas e generalização. Praticar distribuições, amostragem e proporções usadas em avaliação.",
    sources: [
      ["Google ML Crash Course", "https://developers.google.com/machine-learning/crash-course"],
    ],
  },
  ML403: {
    summary: "ML Crash Course, regressão linear, função de perda e gradiente. Derivar e implementar uma atualização de parâmetros.",
    sources: [
      ["Google ML Crash Course", "https://developers.google.com/machine-learning/crash-course"],
    ],
  },
  ML404: {
    summary: "ML Crash Course, dados numéricos e categóricos, conjuntos de treino, validação e teste.",
    sources: [
      ["Google ML Crash Course", "https://developers.google.com/machine-learning/crash-course"],
    ],
  },
  ML405: {
    summary: "ML Crash Course, regressão linear, regressão logística, classificação, overfitting e métricas. Aplicar a um baseline do Intelligent Help Desk.",
    sources: [
      ["Google ML Crash Course", "https://developers.google.com/machine-learning/crash-course"],
    ],
  },
  DL501: {
    summary: "Zero to Hero, micrograd e construção incremental de uma rede.",
    sources: [
      ["Karpathy", "https://karpathy.ai/zero-to-hero.html"],
    ],
  },
  DL502: {
    summary: "Learn the Basics, tensores, dados, autograd e otimização.",
    sources: [
      ["PyTorch", "https://docs.pytorch.org/tutorials/beginner/basics/intro.html"],
    ],
  },
  DL503: {
    summary: "Hugging Face LLM Course, fundamentos de Transformers, tokenização e representações.",
    sources: [
      ["Hugging Face", "https://huggingface.co/learn/llm-course/chapter1/1"],
    ],
  },
  DL504: {
    summary: "Zero to Hero, construção de GPT e atenção.",
    sources: [
      ["Karpathy", "https://karpathy.ai/zero-to-hero.html"],
    ],
  },
  DL505: {
    summary: "Hugging Face LLM Course, uso e ajuste de modelos. Medir qualidade, latência e memória ao comparar estratégias de execução.",
    sources: [
      ["Hugging Face", "https://huggingface.co/learn/llm-course/chapter1/1"],
    ],
  },
  LDM: {
    summary: "TabPFN, exemplos de classificação e regressão tabular. RelBench, datasets, tarefas e baselines relacionais. Usar o Sigma Cortex para comparar com modelos clássicos e documentar limitações.  ·  · .",
    sources: [
      ["TabPFN", "https://github.com/PriorLabs/TabPFN"],
      ["RelBench", "https://star-project.stanford.edu/relbench/"],
    ],
  },
  CAPSTONE: {
    summary: "Usar C4 para desenho e Software Engineering at Google para revisão e testes. A entrega proposta é Lex Intelligence, com relatório, benchmark e defesa.  ·  · .",
    sources: [
      ["C4 Model", "https://c4model.com/"],
      ["Software Engineering at Google", "https://abseil.io/resources/swe-book"],
    ],
  },
};

interface StudyGuide {
  steps: readonly string[];
  practice: string;
}

export const FOUNDATIONS_GUIDE: Readonly<Record<string, StudyGuide | undefined>> = {
  CS101: {
    steps: [
      "Comece com o módulo JavaScript Para Iniciantes da Origamid. Estude 0201–0205 e 0208. Use 0103 para preparar o ambiente se precisar.",
      "Leia as notas da Week 0 do CS50x sobre decomposição, abstração, entradas, saídas, algoritmos e pseudocódigo.",
      "Resolva os dez exercícios do Learning Path com pseudocódigo, implementação em JavaScript e testes de borda.",
      "Implemente a busca em memória do Sigma Search Engine e reúna as evidências para a avaliação e a defesa.",
    ],
    practice: "Teste a busca quando o termo existe, quando está ausente e quando a entrada está vazia.",
  },
  CS102: {
    steps: [
      "Revise os pontos em que teve dificuldade no módulo 02 da Origamid.",
      "Estude 0407, 0601, 0602, 0604 e 0606 para praticar iteração, Promises, JSON e async/await.",
      "Abra as seções 01 e 02 de TypeScript para Iniciantes. Trabalhe inferência, tipos primitivos, unions, interfaces, arrays e null/undefined.",
    ],
    practice: "Adicione tipos a documentos, consultas e resultados do buscador. Teste entradas vazias ou inválidas.",
  },
  CS103: {
    steps: [
      "Estude as semanas 0, 1, 2 e 3 de CS50P. Na semana 4, selecione importação de módulos e bibliotecas do projeto. Siga com as semanas 5 e 6.",
      "Reimplemente um exercício de lógica da CS101 em Python.",
    ],
    practice: "Leia arquivos de teste, normalize texto e conte ocorrências. Registre como o script trata erros de arquivo.",
  },
  CS104: {
    steps: [
      "Revise arrays na Week 2 do CS50x.",
      "Na Week 3, compare busca linear e binária, ordenação e complexidade.",
      "Na Week 5, estude pilhas, filas, árvores e tabelas hash. Aplique os conceitos em JavaScript ou Python.",
    ],
    practice: "Compare uma busca por varredura com um índice invertido usando a mesma coleção de documentos.",
  },
  CS105: {
    steps: [
      "Estude shell, arquivos, entrada e saída no MIT Missing Semester.",
      "No Pro Git, pratique estado, diff, staging, commit e histórico em um repositório de estudo.",
    ],
    practice: "Investigue um erro do buscador com logs, depurador ou um teste mínimo. Registre a hipótese, a correção e como verificou o resultado.",
  },
};

export const CS101_FIRST_SESSION = [
  { minutes: 20, task: "Prepare o ambiente. Se usar Node no Windows, confira node --version. O console do navegador também serve para começar." },
  { minutes: 35, task: "Abra 0201 e a introdução de 0202. Reproduza exemplos com variáveis, números, texto e booleanos." },
  { minutes: 45, task: "Escreva um programa que calcule preço unitário × quantidade. Preveja o resultado antes de rodar. Teste quantidade zero e outro valor." },
  { minutes: 20, task: "Registre as entradas, a saída, os dois testes e uma dúvida para a próxima sessão." },
] as const;

export const CS101_SESSION_LINKS = [
  ["0103 — VS Code, Node e Git", "https://www.origamid.com/curso/javascript-completo-es6/0103-vscode-node-e-git/"],
  ["0201 — Variáveis", "https://www.origamid.com/curso/javascript-completo-es6/0201-variaveis/"],
  ["0202 — Tipos de dados", "https://www.origamid.com/curso/javascript-completo-es6/0202-tipos-de-dados/"],
] as const;
