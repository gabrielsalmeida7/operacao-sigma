import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { requestWebStudy, WEB_STUDY_QUERY, type WebContestState, type WebStudyArea, type WebStudyCourse } from "@/lib/web-study";
import type { WebProgrammingProjects } from "@/lib/web-projects";

interface TrackQueueSectionProps {
  area: WebStudyArea;
  contests: WebContestState;
  courses: WebStudyCourse[];
}

export function TrackQueueSection({ area, contests, courses }: TrackQueueSectionProps) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"atrf" | "dev">(area === "programacao" ? "dev" : "atrf");

  useEffect(() => {
    setTab(area === "programacao" ? "dev" : "atrf");
  }, [area]);

  const projectsQuery = useQuery({
    queryKey: [...WEB_STUDY_QUERY, "projects"],
    queryFn: () => requestWebStudy<WebProgrammingProjects>("/projects"),
  });

  const toggleTaskMutation = useMutation({
    mutationFn: ({ projectId, taskId, completed }: { projectId: number; taskId: number; completed: boolean }) =>
      requestWebStudy(`/projects/${projectId}/tasks/${taskId}/status`, { completed }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [...WEB_STUDY_QUERY, "projects"] });
    },
  });

  const blocks = contests.cycle?.blocks ?? [];
  const completedSet = new Set(contests.cycle?.completedBlockNumbers ?? []);
  const currentNum = contests.cycle?.currentBlockNumber ?? 1;

  const totalHours = courses.reduce((s, c) => s + c.hours, 0);
  const doneHours = courses.filter((c) => c.status === "completed").reduce((s, c) => s + c.hours, 0);

  return (
    <section className="sigma-tech-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-primary">
            {tab === "atrf"
              ? `CICLO ROTATIVO ANPD (TI) · VOLTA ${contests.cycle?.currentLap ?? 1}`
              : "SIGMA 2.0 // FORMAÇÃO AI FULL STACK"}
          </p>
          <h2 className="mt-0.5 text-lg font-bold">
            {tab === "atrf" ? "Fila de Blocos do Ciclo" : "Módulos & Projetos de Programação"}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-border bg-secondary/40 p-1 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setTab("atrf")}
              className={`rounded-lg px-2.5 py-1 transition-colors ${
                tab === "atrf" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              ANPD · Blocos
            </button>
            <button
              type="button"
              onClick={() => setTab("dev")}
              className={`rounded-lg px-2.5 py-1 transition-colors ${
                tab === "dev" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Sigma 2.0 · Dev
            </button>
          </div>
          <Link
            to={tab === "atrf" ? "/cycles" : "/projects"}
            className="rounded-lg border border-primary/35 bg-primary/10 px-2.5 py-1 text-[11px] font-bold text-primary hover:bg-primary/20"
          >
            {tab === "atrf" ? `${completedSet.size}/${blocks.length || 12} concluídos` : `${doneHours}h/${totalHours}h`}
          </Link>
        </div>
      </div>

      {tab === "atrf" ? (
        blocks.length === 0 ? (
          <p className="mt-4 text-xs text-muted-foreground">
            Nenhum ciclo ativo.{" "}
            <Link to="/cycles" className="text-primary hover:underline">
              Configure o ciclo rotativo →
            </Link>
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${Math.min(blocks.length, 16)}, minmax(0, 1fr))` }}>
              {blocks.map((b) => {
                const isNow = b.blockNumber === currentNum;
                const isDone = completedSet.has(b.blockNumber);
                return (
                  <span
                    key={b.id}
                    className={`h-1.5 rounded-full ${
                      isNow
                        ? "bg-primary shadow-[0_0_10px_hsl(var(--primary))]"
                        : isDone
                          ? "bg-primary/45"
                          : "bg-secondary"
                    }`}
                  />
                );
              })}
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {blocks.map((b) => {
                const isNow = b.blockNumber === currentNum;
                const isDone = completedSet.has(b.blockNumber);
                return (
                  <Link
                    key={b.id}
                    to="/cycles"
                    className={`flex items-center gap-2.5 rounded-xl border p-3 transition-colors ${
                      isNow
                        ? "border-primary/60 bg-primary/10 shadow-[0_0_24px_-12px_hsl(var(--primary))]"
                        : isDone
                          ? "border-border bg-secondary/20 opacity-80"
                          : "border-border bg-secondary/35 hover:border-primary/35"
                    }`}
                  >
                    <span
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg text-xs font-extrabold ${
                        isNow
                          ? "bg-primary text-primary-foreground"
                          : isDone
                            ? "bg-primary/20 text-primary"
                            : "bg-secondary text-muted-foreground"
                      }`}
                    >
                      {isDone ? "✓" : String(b.blockNumber).padStart(2, "0")}
                    </span>
                    <div className="min-w-0">
                      <span className={`block text-[9.5px] font-bold uppercase ${isNow ? "text-primary" : "text-muted-foreground"}`}>
                        {isNow ? "ATUAL · " : ""}
                        {b.blockType}
                      </span>
                      <span className="block truncate text-xs font-bold">{b.disciplineName ?? b.blockType}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        )
      ) : (
        <div className="mt-4 space-y-4">
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            {courses.slice(0, 5).map((course) => {
              const pct = course.status === "completed" ? 100 : course.status === "active" ? 50 : course.status === "available" ? 15 : 0;
              return (
                <Link
                  key={course.code}
                  to={`/study?disciplina=${course.code}`}
                  className={`rounded-xl border p-3 transition-colors ${
                    course.status === "active"
                      ? "border-primary/50 bg-primary/10"
                      : "border-border bg-secondary/35 hover:border-primary/35"
                  }`}
                >
                  <span className="text-[10px] font-extrabold text-primary">
                    {course.code} · {course.hours}h
                  </span>
                  <p className="mt-1 truncate text-xs font-bold">{course.name}</p>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                  </div>
                </Link>
              );
            })}
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {(projectsQuery.data?.projects ?? []).slice(0, 2).map((project) => (
              <div key={project.id} className="rounded-xl border border-border bg-secondary/30 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <Link to="/projects" className="truncate text-xs font-bold hover:text-primary">
                    💻 {project.title}
                  </Link>
                  <span className="rounded bg-secondary px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                    {project.status === "DONE" ? "CONCLUÍDO" : project.courseCode ?? "PROJETO"}
                  </span>
                </div>
                {project.tasks.length === 0 ? (
                  <p className="mt-2 text-[11px] text-muted-foreground">Sem subtarefas cadastradas.</p>
                ) : (
                  <ul className="mt-2.5 space-y-1.5">
                    {project.tasks.slice(0, 4).map((task) => {
                      const done = task.status === "DONE";
                      return (
                        <li key={task.id}>
                          <button
                            type="button"
                            disabled={project.status === "DONE" || toggleTaskMutation.isPending}
                            onClick={() =>
                              toggleTaskMutation.mutate({
                                projectId: project.id,
                                taskId: task.id,
                                completed: !done,
                              })
                            }
                            className={`flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-xs transition-colors hover:bg-secondary/60 ${
                              done ? "text-muted-foreground line-through" : "text-foreground"
                            }`}
                          >
                            <span
                              className={`grid h-4 w-4 shrink-0 place-items-center rounded border text-[10px] ${
                                done ? "border-primary bg-primary font-extrabold text-primary-foreground" : "border-border"
                              }`}
                            >
                              {done ? "✓" : ""}
                            </span>
                            <span className="truncate">{task.title}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
