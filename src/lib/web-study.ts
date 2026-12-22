import type { PomodoroPhase } from "./gamification/pomodoro";
import type { CycleState, TopicStudyStatus, TqrPhase } from "./db/types";

export type WebStudyArea = "concurso" | "programacao";

export interface WebStudyTotals {
  seconds: number;
  sessions: number;
  questions: number;
  correct: number;
  mocks: number;
}

export type WebHistoryKind = "session" | "questions" | "mock";

export interface WebHistoryEntry {
  id: number;
  kind: WebHistoryKind;
  timestamp: string;
  disciplineName: string | null;
  durationSec: number;
  resolvedCount: number;
  correctCount: number;
  topicName: string | null;
  segment: number | null;
  isTqr: number;
}

export interface WebHistoryMonth extends WebStudyTotals {
  month: string;
}

export interface WebStudyHistory {
  records: WebHistoryEntry[];
  subjects: { id: number | null; name: string | null }[];
  months: WebHistoryMonth[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  year: number;
  firstYear: number;
  today: string;
}

export interface WebStudyDay extends WebStudyTotals {
  date: string;
}

export interface WebSubjectTotals extends WebStudyTotals {
  id: number | null;
  name: string;
}

export interface WebSettingsState {
  name: string;
  dailyGoalMin: number;
  checkInEnabled: boolean;
  futureTargetDate: string;
}

export interface WebLifeArea {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  color: string;
  icon: string;
  isActive: boolean;
  isProtected: boolean;
  disciplinesCount: number;
  studyMinutesWeek: number;
  habitsDoneWeek: number;
  questsDoneWeek: number;
  score: number;
}

export interface WebHabitDay {
  date: string;
  done: boolean;
}

export interface WebHabit {
  id: number;
  title: string;
  description: string | null;
  lifeAreaId: number | null;
  lifeAreaName: string | null;
  lifeAreaColor: string | null;
  xpReward: number;
  isActive: boolean;
  completedToday: boolean;
  currentStreak: number;
  totalLogs: number;
  last7Days: WebHabitDay[];
}

export interface WebQuest {
  id: number;
  title: string;
  description: string | null;
  lifeAreaId: number | null;
  lifeAreaName: string | null;
  lifeAreaColor: string | null;
  projectId: number | null;
  projectTitle: string | null;
  priority: "HIGH" | "MEDIUM" | "LOW";
  status: "NOT_STARTED" | "IN_PROGRESS" | "DONE";
  xpReward: number;
  dueDate: string | null;
  completedAt: string | null;
  isOverdue: boolean;
  isDueToday: boolean;
}

export interface WebQuestsPayload {
  today: string;
  counts: {
    total: number;
    overdue: number;
    today: number;
    inProgress: number;
    done: number;
  };
  quests: WebQuest[];
}

export interface WebActivityItem {
  id: string;
  kind: "session" | "questions" | "habit" | "quest";
  timestamp: string;
  title: string;
  detail: string;
}

export interface WebFutureProjection {
  userName: string;
  targetLabel: string;
  targetDate: string;
  daysRemaining: number;
  currentTotalHours: number;
  avgMinutesPerDay: number;
  projectedHours: number;
  currentTotalQuestions: number;
  avgQuestionsPerDay: number;
  projectedQuestions: number;
  selectedEditalId: number | null;
  editals: { id: number; name: string; examDate: string }[];
  motivationalText: string;
}

export interface WebGamificationSummary {
  name: string;
  totalXp: number;
  availableXp: number;
  spentXp: number;
  level: number;
  levelCurrentXp: number;
  levelRequiredXp: number;
  levelPercent: number;
  currentStreak: number;
  bestStreak: number;
  totalStudyMin: number;
  totalQuestions: number;
  totalCorrect: number;
  unlockedAchievements: number;
  totalAchievements: number;
}

export interface WebMissionItem {
  id: number;
  code: string;
  type: "DAILY" | "WEEKLY";
  title: string;
  target: number;
  unit: "minutes" | "questions";
  xpReward: number;
  periodKey: string;
  current: number;
  completed: boolean;
  rewarded: boolean;
}

export interface WebAchievementItem {
  id: number;
  code: string;
  title: string;
  category: string;
  threshold: number;
  xpReward: number;
  progress: number;
  unlocked: boolean;
  unlockedAt: string | null;
}

export interface WebRewardItem {
  id: number;
  title: string;
  description: string | null;
  xpCost: number;
  isActive: boolean;
}

export interface WebRewardRedemption {
  id: number;
  rewardId: number | null;
  title: string;
  xpSpent: number;
  redeemedAt: string;
}

export interface WebMandatoryReviewItem {
  topicId: number;
  topicName: string;
  disciplineId: number;
  disciplineName: string;
  lastAccuracyPercent: number | null;
}

export interface WebRewardsPayload {
  totalXp: number;
  availableXp: number;
  spentXp: number;
  rewards: WebRewardItem[];
  redemptions: WebRewardRedemption[];
}

export interface WebStudyWeek {
  today: string;
  start: string;
  end: string;
  previousStart: string;
  previousEnd: string;
  current: WebStudyTotals;
  previous: WebStudyTotals;
  days: WebStudyDay[];
  subjects: WebSubjectTotals[];
  dailyGoalMin: number;
  goalDaysMet: number;
  previousGoalDaysMet: number;
  todayGoalRemainingSec: number;
}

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

export interface WebActiveStudySession extends WebStudySession {
  mode: "free" | "pomodoro" | "tqr";
  pausedAt: number | null;
  pausedMs: number;
  revision: number;
  pomodoroPhase: PomodoroPhase | null;
  pomodoroStartedAt: string | null;
  completedFocuses: number | null;
}

export interface WebStudyState {
  courses: WebStudyCourse[];
  active: WebActiveStudySession | null;
  timerNow: number;
  history: WebStudySession[];
  contests: WebContestState;
  questions: WebQuestionEntry[];
  tqr: WebTqrSession | null;
}

export interface WebQuestionTopic {
  id: number;
  name: string;
  lessonCode: string;
}

export interface WebManagedTopic extends WebQuestionTopic {
  referenceUrl: string | null;
  sortOrder: number;
  totalQuestionsAvailable: number;
  totalResolved: number;
  totalCorrect: number;
  topicStatus: TopicStudyStatus;
  lastAccuracyPercent: number | null;
  webArchived: number;
  segments: {segment:number; resolved:number; correct:number}[];
}

export interface WebQuestionEntry {
  id: number;
  createdAt: string;
  disciplineName: string | null;
  topicName: string | null;
  resolvedCount: number;
  correctCount: number;
  isSimulado: number;
  isTqr: number;
  segment: number | null;
}

export interface WebTqrSession {
  sessionId: number;
  phase: TqrPhase;
  phaseStartedAt: string;
  phasePauseBaseMs: number;
  disciplineName: string;
  topicId: number | null;
  topicName: string | null;
  lessonCode: string | null;
  referenceUrl: string | null;
}

export interface WebContestSubject {
  id: number;
  name: string;
  blockMinutes: number;
  pdfsTotal: number;
  pdfsCurrent: number;
  isInCycle: number;
  cycleState: CycleState;
  studyPhase: "PDF" | "QUESTIONS";
  theoryComplete: number;
  weightPercent: number;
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
  id: number;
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
  updatedAt: string;
  lockedBlockIds: number[];
  completedBlockNumbers: number[];
  weeklySessions: number;
  webWeighted: number;
  webRebuildPending: number;
  canUndo: number;
  blocks: WebCycleBlock[];
}

export interface WebContestState {
  subjects: WebContestSubject[];
  editals: WebContestEdital[];
  archivedEditals: WebContestEdital[];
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

export async function downloadWebBackup(): Promise<Blob> {
  const response = await fetch("/api/study/backup/export");
  if (response.status === 401) throw new Error("Recarregue a página e entre com as credenciais do Sigma.");
  if (!response.ok) {
    const contentType = response.headers.get("Content-Type") ?? "";
    if (contentType.includes("application/json")) {
      const data = await response.json();
      throw new Error(data.error ?? "Não foi possível exportar o backup.");
    }
    throw new Error("Não foi possível exportar o backup.");
  }
  return response.blob();
}

export async function uploadWebBackup(file: File): Promise<{ restored: boolean }> {
  const buffer = await file.arrayBuffer();
  const response = await fetch("/api/study/backup/import", {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body: buffer,
  });
  if (response.status === 401) throw new Error("Recarregue a página e entre com as credenciais do Sigma.");
  if (!response.headers.get("Content-Type")?.includes("application/json")) {
    throw new Error("Não foi possível importar o backup.");
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "Não foi possível importar o backup.");
  return data;
}
