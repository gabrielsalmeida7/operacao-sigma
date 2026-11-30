interface CourseSpec {
  code: string;
  name: string;
  hours: number;
  prerequisites?: readonly string[];
}

interface BlockSpec {
  title: string;
  elective?: boolean;
  courses: readonly CourseSpec[];
}

const BLOCKS: readonly BlockSpec[] = [
  {
    title: "Fundamentos",
    courses: [
      { code: "CS101", name: "Lógica e pensamento computacional", hours: 12 },
      { code: "CS102", name: "JavaScript e TypeScript", hours: 20, prerequisites: ["CS101"] },
      { code: "CS103", name: "Python", hours: 20, prerequisites: ["CS101"] },
      { code: "CS104", name: "Estruturas de dados e algoritmos", hours: 20, prerequisites: ["CS102"] },
      { code: "CS105", name: "Git, Linux e debugging", hours: 8, prerequisites: ["CS101"] },
    ],
  },
  {
    title: "Engenharia de software e produto",
    courses: [
      { code: "SE201", name: "Requisitos", hours: 20 },
      { code: "SE202", name: "Produto", hours: 16 },
      { code: "SE203", name: "Processos", hours: 16 },
      { code: "SE204", name: "Modelagem", hours: 20 },
      { code: "SE205", name: "Documentação", hours: 16 },
      { code: "SE206", name: "Spec-Driven Development", hours: 12 },
    ],
  },
  {
    title: "Full stack",
    courses: [
      { code: "SWE301", name: "Backend e APIs", hours: 24 },
      { code: "SWE302", name: "SQL e dados", hours: 20 },
      { code: "SWE303", name: "Frontend", hours: 12 },
      { code: "SWE304", name: "Arquitetura e padrões", hours: 24 },
      { code: "SWE305", name: "Qualidade e testes", hours: 20 },
    ],
  },
  {
    title: "Applied AI",
    courses: [
      { code: "AI601", name: "APIs e saídas estruturadas", hours: 12 },
      { code: "AI602", name: "Prompt e contexto", hours: 16 },
      { code: "AI603", name: "RAG", hours: 24 },
      { code: "AI604", name: "Agentes e workflows", hours: 24 },
      { code: "AI605", name: "MCP", hours: 12 },
      { code: "AI606", name: "Avaliação de IA", hours: 12 },
    ],
  },
  {
    title: "Arquitetura de sistemas e MLOps",
    courses: [
      { code: "OPS701", name: "Infraestrutura e DevOps", hours: 20 },
      { code: "OPS702", name: "MLOps e LLMOps", hours: 24 },
      { code: "OPS703", name: "Sistemas distribuídos", hours: 20 },
      { code: "OPS704", name: "Segurança e governança", hours: 20 },
      { code: "OPS705", name: "Observabilidade, performance e custos", hours: 16 },
    ],
  },
  {
    title: "Matemática, dados e ML",
    courses: [
      { code: "ML401", name: "Álgebra linear", hours: 24 },
      { code: "ML402", name: "Probabilidade e estatística", hours: 24 },
      { code: "ML403", name: "Cálculo e otimização", hours: 16 },
      { code: "ML404", name: "Engenharia e exploração de dados", hours: 20 },
      { code: "ML405", name: "ML clássico", hours: 36 },
    ],
  },
  {
    title: "Deep learning e LLMs",
    courses: [
      { code: "DL501", name: "Redes neurais e backpropagation", hours: 28 },
      { code: "DL502", name: "PyTorch", hours: 24 },
      { code: "DL503", name: "NLP e embeddings", hours: 20 },
      { code: "DL504", name: "Attention e Transformers", hours: 28 },
      { code: "DL505", name: "Inferência, fine-tuning e quantização", hours: 20 },
    ],
  },
  {
    title: "LDM e inteligência preditiva",
    elective: true,
    courses: [{ code: "LDM", name: "Modelos tabulares, relacionais e preditivos", hours: 80 }],
  },
  {
    title: "Capstone e pesquisa aplicada",
    courses: [{ code: "CAPSTONE", name: "Projeto final de pesquisa aplicada", hours: 80 }],
  },
];

let previousCoreCourses: string[] = [];
export const PROGRAMMING_PLAN = BLOCKS.map((block) => {
  const previousBlock = previousCoreCourses;
  if (!block.elective) previousCoreCourses = block.courses.map(({ code }) => code);
  return {
    ...block,
    courses: block.courses.map((course) => ({
      ...course,
      prerequisites: [...previousBlock, ...(course.prerequisites ?? [])],
      disciplineName: course.code === "LDM" || course.code === "CAPSTONE"
        ? course.name
        : course.code + " — " + course.name,
    })),
  };
});

export const PROGRAMMING_COURSES = PROGRAMMING_PLAN.flatMap(({ courses }) => courses);

export const ASSESSMENT = [
  { key: "theory", label: "Teoria", weight: 20 },
  { key: "practice", label: "Prática sem IA", weight: 30 },
  { key: "project", label: "Projeto", weight: 35 },
  { key: "defense", label: "Defesa técnica", weight: 15 },
] as const;

export type AssessmentScores = Record<(typeof ASSESSMENT)[number]["key"], number>;

export function evaluateAssessment(scores: AssessmentScores) {
  const valid = ASSESSMENT.every(({ key }) => {
    const score = scores[key];
    return Number.isFinite(score) && score >= 0 && score <= 10
      && Math.abs(score * 100 - Math.round(score * 100)) < 1e-8;
  });
  if (!valid) return null;
  const weighted = ASSESSMENT.reduce((sum, { key, weight }) => sum + Math.round(scores[key] * 100) * weight, 0);
  return {
    average: weighted / 10000,
    passed: weighted >= 80000 && ASSESSMENT.every(({ key }) => scores[key] >= 7),
  };
}
