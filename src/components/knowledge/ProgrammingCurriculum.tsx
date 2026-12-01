import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ChevronRight, LockKeyhole } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getDb } from "@/lib/db/client";
import { completeProgrammingCourse, type CourseStatus } from "@/lib/db/programming-curriculum";
import { ASSESSMENT, evaluateAssessment, PROGRAMMING_COURSES, PROGRAMMING_PLAN, type AssessmentScores } from "@/lib/programming-plan";
import { PROGRAMMING_CURRICULUM_QUERY, useProgrammingCurriculum } from "@/hooks/useProgrammingCurriculum";

const STATUS: Record<CourseStatus, string> = {
  locked: "Bloqueada",
  available: "Disponível",
  active: "Em andamento",
  completed: "Concluída",
};

const INITIAL_SCORES = { theory: "", practice: "", project: "", defense: "" };
const gradeFormat = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 2 });

function CompletionForm({ name, onSubmit, onComplete, restoreFocus }: {
  onSubmit: SaveCompletion;
  name: string;
  onComplete: () => void;
  restoreFocus: () => void;
}) {
  const [grades, setGrades] = useState(INITIAL_SCORES);
  const [evidence, setEvidence] = useState("");
  const [criteriaConfirmed, setCriteriaConfirmed] = useState(false);
  const scores: AssessmentScores = {
    theory: grades.theory ? Number(grades.theory.replace(",", ".")) : NaN,
    practice: grades.practice ? Number(grades.practice.replace(",", ".")) : NaN,
    project: grades.project ? Number(grades.project.replace(",", ".")) : NaN,
    defense: grades.defense ? Number(grades.defense.replace(",", ".")) : NaN,
  };
  const assessment = evaluateAssessment(scores);
  const submission = useMutation({
    mutationFn: () => onSubmit(scores, evidence, criteriaConfirmed),
    onSuccess: onComplete,
  });

  return (
    <DialogContent className="max-h-[85vh] overflow-y-auto" onCloseAutoFocus={(event) => {
      event.preventDefault();
      restoreFocus();
    }}>
      <DialogHeader>
        <DialogTitle>Registrar conclusão</DialogTitle>
        <DialogDescription>{name}</DialogDescription>
      </DialogHeader>
      <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); submission.mutate(); }}>
        <div className="grid grid-cols-2 gap-3">
          {ASSESSMENT.map(({ key, label, weight }) => (
            <div className="space-y-1.5" key={key}>
              <Label htmlFor={key}>{label} ({weight}%)</Label>
              <Input
                id={key}
                inputMode="decimal"
                required
                value={grades[key]}
                onChange={(event) => setGrades({ ...grades, [key]: event.target.value })}
              />
            </div>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">Notas de 0 a 10, com até duas casas decimais. Média mínima 8,0 e mínimo 7,0 em cada componente. Os cortes são aplicados antes do arredondamento.</p>
        {assessment && (
          <p className="text-sm" role="status">
            Média {gradeFormat.format(assessment.average)} · {assessment.passed ? "Notas aprovadas" : "Cortes ainda não atingidos"}
          </p>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="course-evidence">Nota ou link das evidências no Obsidian</Label>
          <Input id="course-evidence" required value={evidence} onChange={(event) => setEvidence(event.target.value)} />
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1 accent-primary" required checked={criteriaConfirmed} onChange={(event) => setCriteriaConfirmed(event.target.checked)} />
          <span>Confirmei os critérios do regulamento, as entregas, a defesa e a atualização dos registros acadêmicos no Obsidian.</span>
        </label>
        {submission.error && <p role="alert" className="text-sm text-destructive">{submission.error.message}</p>}
        <div className="flex justify-end">
          <Button type="submit" disabled={!assessment?.passed || !evidence.trim() || !criteriaConfirmed || submission.isPending}>
            {submission.isPending ? "Registrando…" : "Confirmar conclusão"}
          </Button>
        </div>
      </form>
    </DialogContent>
  );
}

type SaveCompletion = (scores: AssessmentScores, evidence: string, criteriaConfirmed: boolean) => Promise<unknown>;

export function ProgrammingCurriculum() {
  const curriculum = useProgrammingCurriculum();
  const queryClient = useQueryClient();
  return <ProgrammingCurriculumView
    courses={(curriculum.data ?? []).map((course) => ({
      ...course, studyUrl: "/study?disciplina=" + course.disciplineId,
    }))}
    pending={curriculum.isPending}
    retry={curriculum.isError ? () => void curriculum.refetch() : undefined}
    save={async (code, scores, evidence, confirmed) => {
      await completeProgrammingCourse(await getDb(), code, scores, evidence, confirmed);
      await queryClient.invalidateQueries({ queryKey: PROGRAMMING_CURRICULUM_QUERY });
    }}
  />;
}

interface CurriculumRow {
  courseCode: string;
  status: CourseStatus;
  missing: string[];
  evidence?: string | null;
  studyUrl: string;
}

export function ProgrammingCurriculumView({ courses, pending, retry, save }: {
  courses: CurriculumRow[];
  pending?: boolean;
  retry?: () => void;
  save: (code: string, ...args: Parameters<SaveCompletion>) => Promise<unknown>;
}) {
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [notification, setNotification] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const progress = new Map(courses.map((course) => [course.courseCode, course]));
  const selected = PROGRAMMING_COURSES.find(({ code }) => code === selectedCode);
  const completed = courses.filter(({ status }) => status === "completed").length;
  const totalHours = PROGRAMMING_COURSES.reduce((sum, course) => sum + course.hours, 0);

  return (
    <section className="space-y-4" aria-labelledby="programming-title">
      <div>
        <h2 ref={heading} tabIndex={-1} id="programming-title" className="text-xl font-semibold">Formação Sigma2.0</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {totalHours}h na grade · {completed} de {PROGRAMMING_COURSES.length} concluídas
        </p>
      </div>
      {notification && <p role="status" className="text-sm text-primary">{notification}</p>}
      {pending && <p role="status" className="text-sm text-muted-foreground">Carregando currículo…</p>}
      {retry && (
        <div className="flex items-center gap-3" role="alert">
          <p>Não foi possível carregar a grade.</p>
          <Button variant="outline" size="sm" onClick={retry}>Tentar novamente</Button>
        </div>
      )}

      {!pending && !retry && PROGRAMMING_PLAN.map((block) => {
        const hours = block.courses.reduce((sum, course) => sum + course.hours, 0);
        const canStudy = block.courses.some(({ code }) => ["active", "available"].includes(progress.get(code)?.status ?? ""));
        const blockDone = block.courses.filter(({ code }) => progress.get(code)?.status === "completed").length;
        return (
          <details key={block.title} open={canStudy} className="group rounded-lg border border-border">
            <summary className="flex cursor-pointer items-center gap-3 rounded-lg px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
              <ChevronRight size={16} aria-hidden className="shrink-0 text-muted-foreground group-open:rotate-90" />
              <span className="flex-1 font-medium">{block.title}{block.elective && <span className="ml-2 text-xs text-muted-foreground">Eletiva</span>}</span>
              <span className="text-xs tabular-nums text-muted-foreground">{blockDone}/{block.courses.length} · {hours}h</span>
            </summary>
            <ul className="divide-y divide-border border-t border-border">
              {block.courses.map((course) => {
                const row = progress.get(course.code);
                return (
                  <li key={course.code} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{course.disciplineName} <span className="ml-1 text-xs text-muted-foreground">· {course.hours}h</span></p>
                      {row?.status === "locked" && (
                        <p className="mt-1 flex items-baseline gap-1.5 text-xs text-muted-foreground">
                          <LockKeyhole className="h-3 w-3 shrink-0" aria-hidden /> Conclua {row.missing.join(", ")}.
                        </p>
                      )}
                      {row?.status === "completed" && row.evidence && (
                        <p className="mt-1 break-words text-xs text-muted-foreground">Evidências · {row.evidence}</p>
                      )}
                    </div>
                    {row && <Badge variant={row.status === "active" ? "default" : "outline"}>{STATUS[row.status]}</Badge>}
                    {row && row.status !== "locked" && (
                      <div className="flex flex-wrap gap-2">
                        <Button asChild variant="outline" size="sm">
                          <Link to={row.studyUrl}>{row.status === "completed" ? "Revisar" : "Estudar"}</Link>
                        </Button>
                        {row.status !== "completed" && (
                          <Button size="sm" variant="secondary" onClick={(event) => { trigger.current = event.currentTarget; setSelectedCode(course.code); }}>Registrar conclusão</Button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}

      <Dialog open={selected !== undefined} onOpenChange={(open) => { if (!open) setSelectedCode(null); }}>
        {selected && (
          <CompletionForm
            onSubmit={(...args) => save(selected.code, ...args)}
            name={selected.disciplineName}
            restoreFocus={() => (trigger.current?.isConnected ? trigger.current : heading.current)?.focus()}
            onComplete={() => {
              setNotification(selected.code + " concluída. Os pré-requisitos da grade foram atualizados.");
              setSelectedCode(null);
            }}
          />
        )}
      </Dialog>
    </section>
  );
}
