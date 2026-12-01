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
  startedAt: string;
  endedAt: string | null;
  durationSec: number;
}

export interface WebStudyState {
  courses: WebStudyCourse[];
  active: WebStudySession | null;
  history: WebStudySession[];
}
