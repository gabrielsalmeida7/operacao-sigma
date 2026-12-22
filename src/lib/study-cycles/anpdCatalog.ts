import type { CognitiveGroup, CycleRole, CycleState, StudyPriority } from "@/lib/db/types";

export interface AnpdCatalogEntry {
  name: string;
  slug: string;
  aliases?: string[];
  cycleRole: CycleRole;
  cycleState: CycleState;
  weightPercent: number;
  cognitiveGroup: CognitiveGroup;
  unlockAfterSlug: string | null;
  cycleSortOrder: number;
  isInCycle: boolean;
  studyPriority: StudyPriority;
  blockMinutes: number;
}

export const ANPD_EDITAL = {
  name: "ANPD — Especialista em Regulação (Cargo 4: TI)",
  organ: "ANPD · Cebraspe",
  examDate: "2027-04-18",
  notes: "Edital nº 1/2026 (Cebraspe) · Certo/Errado · P1 Básicos (50 itens) + P2 Específicos TI (70 itens) + Discursiva.",
} as const;

/**
 * 11 matérias oficiais do Edital ANPD 2026 — Cargo 4 (Tecnologia da Informação):
 * 5 de Conhecimentos Básicos (P1) + 6 de Conhecimentos Específicos de TI (P2).
 * Pesos somam 100% (40% P1 / 60% P2, refletindo a proporção 50/70 da prova).
 */
export const ANPD_TI_CATALOG: AnpdCatalogEntry[] = [
  // ── CONHECIMENTOS BÁSICOS (P1 — 50 itens) ───────────────────────────────
  {
    name: "Proteção de Dados Pessoais, LGPD e Plataformas Digitais",
    slug: "anpd-lgpd-plataformas",
    cycleRole: "BASE",
    cycleState: "ACTIVE",
    weightPercent: 12,
    cognitiveGroup: "LAW",
    unlockAfterSlug: null,
    cycleSortOrder: 1,
    isInCycle: true,
    studyPriority: "VERY_HIGH",
    blockMinutes: 50,
  },
  {
    name: "Língua Portuguesa",
    slug: "portugues",
    aliases: ["Português", "Língua Portuguesa"],
    cycleRole: "BASE",
    cycleState: "ACTIVE",
    weightPercent: 10,
    cognitiveGroup: "LANGUAGE",
    unlockAfterSlug: null,
    cycleSortOrder: 2,
    isInCycle: true,
    studyPriority: "HIGH",
    blockMinutes: 50,
  },
  {
    name: "Noções de Direito Administrativo",
    slug: "direito-administrativo",
    aliases: ["Direito Administrativo"],
    cycleRole: "BASE",
    cycleState: "ACTIVE",
    weightPercent: 7,
    cognitiveGroup: "LAW",
    unlockAfterSlug: null,
    cycleSortOrder: 3,
    isInCycle: true,
    studyPriority: "MEDIUM",
    blockMinutes: 50,
  },
  {
    name: "Noções de Regulação e Agências Reguladoras",
    slug: "anpd-regulacao-agencias",
    cycleRole: "BASE",
    cycleState: "ACTIVE",
    weightPercent: 6,
    cognitiveGroup: "LAW",
    unlockAfterSlug: null,
    cycleSortOrder: 4,
    isInCycle: true,
    studyPriority: "MEDIUM",
    blockMinutes: 50,
  },
  {
    name: "Ética Pública e Responsabilidade Profissional",
    slug: "anpd-etica-publica",
    cycleRole: "BASE",
    cycleState: "ACTIVE",
    weightPercent: 5,
    cognitiveGroup: "LANGUAGE",
    unlockAfterSlug: null,
    cycleSortOrder: 5,
    isInCycle: true,
    studyPriority: "MEDIUM",
    blockMinutes: 50,
  },

  // ── CONHECIMENTOS ESPECÍFICOS — CARGO 4: TI (P2 — 70 itens) ─────────────
  {
    name: "Segurança da Informação, Gestão de Riscos e Privacidade",
    slug: "anpd-seguranca-privacidade",
    cycleRole: "SPECIFIC",
    cycleState: "ACTIVE",
    weightPercent: 13,
    cognitiveGroup: "EXACT",
    unlockAfterSlug: null,
    cycleSortOrder: 6,
    isInCycle: true,
    studyPriority: "VERY_HIGH",
    blockMinutes: 50,
  },
  {
    name: "Criptografia, Anonimização e Proteção de Dados",
    slug: "anpd-criptografia-protecao",
    cycleRole: "SPECIFIC",
    cycleState: "ACTIVE",
    weightPercent: 11,
    cognitiveGroup: "EXACT",
    unlockAfterSlug: null,
    cycleSortOrder: 7,
    isInCycle: true,
    studyPriority: "VERY_HIGH",
    blockMinutes: 50,
  },
  {
    name: "Segurança de Redes e Defesa Cibernética",
    slug: "anpd-seguranca-redes",
    cycleRole: "SPECIFIC",
    cycleState: "ACTIVE",
    weightPercent: 10,
    cognitiveGroup: "EXACT",
    unlockAfterSlug: null,
    cycleSortOrder: 8,
    isInCycle: true,
    studyPriority: "HIGH",
    blockMinutes: 50,
  },
  {
    name: "Bancos de Dados e Engenharia de Dados",
    slug: "anpd-bancos-engenharia-dados",
    cycleRole: "SPECIFIC",
    cycleState: "ACTIVE",
    weightPercent: 10,
    cognitiveGroup: "EXACT",
    unlockAfterSlug: null,
    cycleSortOrder: 9,
    isInCycle: true,
    studyPriority: "HIGH",
    blockMinutes: 50,
  },
  {
    name: "Inteligência Artificial, ML e Governança de Algoritmos",
    slug: "anpd-ia-governanca-algoritmos",
    cycleRole: "SPECIFIC",
    cycleState: "ACTIVE",
    weightPercent: 9,
    cognitiveGroup: "EXACT",
    unlockAfterSlug: null,
    cycleSortOrder: 10,
    isInCycle: true,
    studyPriority: "HIGH",
    blockMinutes: 50,
  },
  {
    name: "Análise de Código Malicioso e Engenharia Reversa",
    slug: "anpd-codigo-malicioso",
    cycleRole: "SPECIFIC",
    cycleState: "ACTIVE",
    weightPercent: 7,
    cognitiveGroup: "EXACT",
    unlockAfterSlug: null,
    cycleSortOrder: 11,
    isInCycle: true,
    studyPriority: "MEDIUM",
    blockMinutes: 50,
  },
];

export const ANPD_TI_SLUGS = new Set(ANPD_TI_CATALOG.map((d) => d.slug));
