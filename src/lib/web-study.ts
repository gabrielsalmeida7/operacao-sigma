export interface WebStudyCourse {
  code: string;
  name: string;
  hours: number;
  status: "locked" | "available" | "active" | "completed";
  missing: string[];
  evidence?: string | null;
}

export interface WebStudySession {
  id: number;
  courseCode: string;
  disciplineName: string;
  area: "concurso" | "programacao";
  startedAt: string;
  endedAt: string | null;
  durationSec: number;
}

export interface WebStudyState {
  courses: WebStudyCourse[];
  active: WebStudySession | null;
  history: WebStudySession[];
  contests: WebContestState;
}

export interface WebContestSubject {
  id: number;
  name: string;
  blockMinutes: number;
  bookmarkLessonCode: string | null;
  bookmarkPdfName: string | null;
  bookmarkNote: string | null;
}

export interface WebContestEdital {
  id: number;
  name: string;
  organ: string | null;
  examDate: string;
  notes: string | null;
  subjectIds: number[];
}

export interface WebCycleBlock {
  blockNumber: number;
  blockType: string;
  disciplineId: number | null;
  disciplineName: string | null;
  thematicFocus: string | null;
  studyHint: string | null;
}

export interface WebContestCycle {
  id: number;
  name: string;
  editalId: number | null;
  currentBlockNumber: number;
  currentLap: number;
  sessionMinutes: number;
  blocks: WebCycleBlock[];
}

export interface WebContestState {
  subjects: WebContestSubject[];
  editals: WebContestEdital[];
  cycle: WebContestCycle | null;
}

export function contestCourseCode(id: number) {
  return "concurso-" + id;
}

export const WEB_STUDY_QUERY = ["web-study"] as const;

export async function requestWebStudy<T>(path: string, body?: object): Promise<T> {
  const response = await fetch("/api/study" + path, body ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  } : undefined);
  if (response.status === 401) throw new Error("Recarregue a página e entre com as credenciais do Sigma.");
  if (!response.headers.get("Content-Type")?.includes("application/json")) {
    throw new Error("A API de estudo está indisponível.");
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "Não foi possível concluir a operação.");
  return data;
}
