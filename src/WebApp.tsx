import { BrowserRouter, Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useOutletContext, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BookOpen, ChartColumn, FileText, GitBranch, History, LayoutDashboard, RefreshCw, Shield, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StudyMaterials } from "@/components/study/StudyMaterials";
import { ProgrammingCurriculumView } from "@/components/knowledge/ProgrammingCurriculum";
import { cn, formatDuration } from "@/lib/utils";
import { contestCourseCode, requestWebStudy as request, WEB_STUDY_QUERY as studyKey, type WebStudyState } from "@/lib/web-study";
import { WebEditals, WebCycles, WebCycleGuide } from "@/routes/WebContests";
import { WebQuestionForm, WebQuestionHistory, WebTqr } from "@/routes/WebQuestions";
import { WebPomodoro, useWebClock } from "@/routes/WebTimerControls";
import { POMODORO_PHASE_SECONDS } from "@/lib/gamification/pomodoro";
import { elapsedTimerMs } from "@/lib/web-timer";

import { WebTopics } from "@/routes/WebTopics";
import { WebStudyDashboard, WebWeeklyReport } from "@/routes/WebStudyReports";

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const reportingPages = [
  { path: "/dashboard", label: "Painel de estudos", icon: LayoutDashboard },
  { path: "/weekly", label: "Relatório semanal", icon: ChartColumn },
];
const areaPaths = ["/dashboard", "/weekly", "/study", "/history"];

const pages = [
  ...reportingPages,
  { path: "/knowledge", label: "Conhecimento", icon: GitBranch },
  { path: "/study", label: "Estudo", icon: Timer },
  { path: "/history", label: "Histórico", icon: History },
];
const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

const contestPages = [
  ...reportingPages,
  { path: "/editals", label: "Editais", icon: FileText },
  { path: "/cycles", label: "Ciclos", icon: RefreshCw },
  { path: "/topics", label: "Tópicos", icon: GitBranch },
  { path: "/cycle-guide", label: "Guia do Ciclo", icon: BookOpen },
  { path: "/study", label: "Estudo", icon: Timer },
  { path: "/history", label: "Histórico", icon: History },
];

function useContestArea() {
  const { pathname, search } = useLocation();
  return ["/editals", "/cycles", "/cycle-guide", "/topics"].includes(pathname)
    || (areaPaths.includes(pathname) && new URLSearchParams(search).get("area") === "concurso");
}

function WebLayout() {
  const contests = useContestArea();
  const { pathname, search } = useLocation();
  const reportPage = reportingPages.some(({ path }) => path === pathname);
  function areaDestination(contest: boolean) {
    if (!reportPage) return contest ? "/editals" : "/knowledge";
    const params = new URLSearchParams(search);
    if (contest) params.set("area", "concurso");
    else params.delete("area");
    return { pathname, search: params.toString() };
  }
  const study = useQuery({ queryKey: studyKey, queryFn: () => request<WebStudyState>("") });
  return (
    <div className="min-h-screen bg-background text-foreground md:grid md:grid-cols-[14rem_minmax(0,1fr)]">
      <aside className="border-b border-border bg-sigma-panel md:sticky md:top-0 md:h-screen md:self-start md:border-b-0 md:border-r">
        <div className="flex items-center gap-3 px-4 pt-4 md:px-5 md:pt-6">
          <Shield className="h-6 w-6 shrink-0 text-primary" aria-hidden />
          <p className="font-semibold">Operação Sigma</p>
        </div>
        <div role="group" aria-label="Área de estudo" className="flex flex-wrap gap-2 px-4 pt-4 md:grid md:px-5">
          <Link className={cn("rounded-md border border-border px-3 py-2 text-sm", !contests && "bg-primary/15 text-primary")} to={areaDestination(false)} aria-current={!contests ? "true" : undefined}>Programação</Link>
          <Link className={cn("rounded-md border border-border px-3 py-2 text-sm", contests && "bg-primary/15 text-primary")} to={areaDestination(true)} aria-current={contests ? "true" : undefined}>Concursos</Link>
        </div>
        <nav aria-label="Menu principal" className="flex flex-wrap gap-1 p-3 md:mt-5 md:grid">
          {(contests ? contestPages : pages).map(({ path, label, icon: Icon }) => (
            <NavLink key={path} to={contests && areaPaths.includes(path) ? path + "?area=concurso" : path} className={({ isActive }) => cn(
              "flex items-center gap-2 rounded-md px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isActive ? "bg-primary/15 font-medium text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}>
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>
        {study.data?.active && <Link className="mx-4 mb-4 block text-sm text-primary hover:underline md:mt-4" to={"/study?" + new URLSearchParams({ area: study.data.active.area, modo: study.data.active.mode }).toString()}>Sessão em andamento</Link>}
      </aside>
      <main className="mx-auto w-full max-w-6xl min-w-0 px-4 py-6 sm:px-6 md:py-8">
        {study.isPending ? <p role="status" className="text-muted-foreground">Carregando estudos…</p>
          : study.isError ? (
            <div role="alert" className="space-y-3">
              <p>{study.error.message}</p>
              <Button variant="outline" onClick={() => void study.refetch()}>Tentar novamente</Button>
            </div>
          ) : <Outlet context={study.data} />}
      </main>
    </div>
  );
}

function InitialWebPage() {
  const { hash } = useLocation();
  return <Navigate to={hash === "#historico" ? "/history" : "/dashboard"} replace />;
}

function WebKnowledge() {
  const { courses } = useOutletContext<WebStudyState>();
  const client = useQueryClient();
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Conhecimento</h1>
      <ProgrammingCurriculumView
        courses={courses.map((course) => ({ ...course, courseCode: course.code, studyUrl: "/study?disciplina=" + course.code }))}
        save={async (code, scores, evidence, criteriaConfirmed) => {
          await request("/courses/" + encodeURIComponent(code) + "/complete", { scores, evidence, criteriaConfirmed });
          await client.invalidateQueries({ queryKey: studyKey });
        }}
      />
    </div>
  );
}

function WebStudy() {
  const state = useOutletContext<WebStudyState>();
  const { active, courses, contests } = state;
  const contestPage = useContestArea();
  const client = useQueryClient();
  const [search, setSearch] = useSearchParams();
  const contestStudy = active ? active.area === "concurso" : contestPage;
  const requested = search.get("modo");
  const selectedMode = requested === "pomodoro" || (requested === "tqr" && contestStudy) ? requested : "free";
  const mode = active?.mode ?? selectedMode;
  const tqrMode = mode === "tqr";
  const paused = Boolean(active && active.pausedAt !== null);
  const clock = useWebClock(state.timerNow, Boolean(active && !paused && (mode === "free" || (mode === "pomodoro" && active.pomodoroStartedAt))));
  const options = contestStudy
    ? contests.subjects.map((subject) => ({ code: contestCourseCode(subject.id), name: subject.name, status: "available", missing: [] }))
    : courses;
  const choice = search.get("disciplina") ?? (contestStudy ? "" : "CS101");
  const course = options.find(({ code }) => code === (active?.courseCode ?? choice))
    ?? options.find((item) => item.status !== "locked");
  const selectedSubject = contestStudy ? contests.subjects.find((subject) => contestCourseCode(subject.id) === course?.code) : undefined;
  const elapsed = active ? Math.floor(elapsedTimerMs(active.startedAt, active.pausedAt, active.pausedMs, clock) / 1000) : 0;
  function modeParams(target: string, discipline = course?.code) {
    return { ...(contestStudy ? { area: "concurso" } : {}), ...(target !== "free" ? { modo: target } : {}), ...(discipline ? { disciplina: discipline } : {}) };
  }

  const session = useMutation({
    mutationFn: ({ path, body }: { path: string; body: object }) => request(path, body),
    onSettled: () => client.invalidateQueries({ queryKey: studyKey }),
  });

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Estudo · {contestStudy ? "Concursos" : "Programação"}</h1>
      <nav aria-label="Modo de estudo" className="flex flex-wrap gap-2">
        {[{ id: "free", label: "Cronômetro livre" }, { id: "pomodoro", label: "Pomodoro" }, ...(contestStudy ? [{ id: "tqr", label: "TQR do ciclo" }] : [])]
          .map(({ id, label }) => <Button key={id} asChild variant={mode === id ? "secondary" : "outline"}>
            <Link to={"/study?" + new URLSearchParams(modeParams(id)).toString()} aria-current={mode === id ? "page" : undefined}>{label}</Link>
          </Button>)}
      </nav>
      {active && mode !== selectedMode &&
        <p className="text-sm text-muted-foreground">Finalize a sessão em andamento para trocar de modo.</p>}
      {tqrMode ? <WebTqr state={state} /> : <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <section aria-labelledby="web-clock-heading" className="space-y-5 rounded-lg border border-border bg-card p-5 xl:col-start-1 xl:row-start-1">
          <h2 id="web-clock-heading" className="flex items-center gap-2 font-semibold"><BookOpen className="h-5 w-5 text-primary" aria-hidden /> {mode === "pomodoro" ? "Pomodoro" : "Cronômetro"}</h2>
          <div className="space-y-2">
            <label className="block text-sm font-medium" htmlFor="web-course">Disciplina</label>
            <select id="web-course" value={course?.code ?? ""} disabled={Boolean(active) || session.isPending} onChange={(event) => {
              setSearch(modeParams(mode, event.target.value), { replace: true });
            }} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {options.map((item) => <option key={item.code} value={item.code} disabled={item.status === "locked"}>
                {item.name}{item.status === "locked" ? " · Bloqueada" : ""}
              </option>)}
            </select>
          </div>
          {course?.status === "locked" && <p className="text-sm text-muted-foreground">Conclua {course.missing.join(", ")} para liberar esta disciplina.</p>}
          {mode === "pomodoro" && active ? <WebPomodoro key={active.id} session={active} now={clock} /> : <>
            <div className="text-center">
              <p aria-label={mode === "pomodoro" ? "Tempo restante" : "Tempo estudado"}
                className="font-mono text-4xl tabular-nums text-primary">
                {mode === "pomodoro" ? formatDuration(POMODORO_PHASE_SECONDS.focus) : formatDuration(elapsed)}
              </p>
              <p className="mt-2 text-sm text-muted-foreground" role="status">
                {paused ? "Sessão pausada" : active ? "Sessão em andamento" : "Pronto para iniciar"}
              </p>
              {mode === "pomodoro" && <p className="mt-1 text-sm text-muted-foreground">25 min de foco · pausas de 5 min · pausa de 15 min a cada quatro focos</p>}
            </div>
            {session.error && <p role="alert" className="text-sm text-destructive">{session.error.message}</p>}
            <div className="flex flex-wrap justify-center gap-2">
              {active ? <>
                <Button variant="outline" disabled={session.isPending} onClick={() => session.mutate({
                  path: "/sessions/" + active.id + "/timer",
                  body: { action: paused ? "resume" : "pause", revision: active.revision },
                })}>{paused ? "Retomar" : "Pausar"}</Button>
                <Button disabled={session.isPending} onClick={() => session.mutate({ path: "/sessions/" + active.id + "/finish", body: {} })}>Finalizar sessão</Button>
              </> : <Button disabled={!course || course.status === "locked" || session.isPending} onClick={() => course && session.mutate({
                path: "/sessions", body: { code: course.code, mode },
              })}>{mode === "pomodoro" ? "Iniciar foco" : "Iniciar sessão"}</Button>}
            </div>
          </>}
        </section>
        {selectedSubject && <aside className="space-y-3 rounded-lg border border-border bg-card p-5 xl:col-start-2 xl:row-start-1">
          <h2 className="font-semibold">{selectedSubject.name}</h2>
          {selectedSubject.bookmarkPdfName && <p className="text-sm text-muted-foreground">{selectedSubject.bookmarkPdfName}</p>}
          {selectedSubject.bookmarkLessonCode && <p className="text-sm text-muted-foreground">Aula {selectedSubject.bookmarkLessonCode}</p>}
          {selectedSubject.bookmarkNote && <p className="whitespace-pre-wrap text-sm">{selectedSubject.bookmarkNote}</p>}
          <Button asChild variant="outline" size="sm"><Link to="/cycles">Ver ciclo</Link></Button>
        </aside>}
        {selectedSubject && <WebQuestionForm key={selectedSubject.id} subject={selectedSubject} />}
        {!contestStudy && course && <StudyMaterials key={course.code} code={course.code} name={course.name} />}
      </div>}
    </div>
  );
}

function WebHistory() {
  const { history, questions } = useOutletContext<WebStudyState>();
  const contests = useContestArea();
  const sessions = history.filter((item) => item.area === (contests ? "concurso" : "programacao"));
  return (
    <section aria-labelledby="web-history-heading" className="space-y-5">
      <h1 id="web-history-heading" className="text-3xl font-bold tracking-tight">{contests ? "Histórico de Concursos" : "Histórico de sessões"}</h1>
      {contests && <h2 className="text-xl font-semibold">Sessões de estudo</h2>}
      {sessions.length === 0
        ? <div className="space-y-3 rounded-lg border border-border bg-card p-5">
            <p className="text-sm text-muted-foreground">As sessões finalizadas aparecem aqui.</p>
            <Button asChild variant="outline"><Link to={contests ? "/study?area=concurso" : "/study"}>Ir para Estudo</Link></Button>
          </div>
        : <ul className="divide-y divide-border rounded-lg border border-border bg-card">
            {sessions.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
              <div><p className="font-medium">{item.disciplineName}</p>
                <time className="text-sm text-muted-foreground" dateTime={item.startedAt}>{dateFormat.format(new Date(item.startedAt))}</time></div>
              <span className="font-mono text-sm tabular-nums">{formatDuration(item.durationSec)}</span>
            </li>)}
          </ul>}
      {contests && <WebQuestionHistory entries={questions} />}
    </section>
  );
}

function WebReportsPage({ weekly = false }: { weekly?: boolean }) {
  const area = useContestArea() ? "concurso" : "programacao";
  return weekly ? <WebWeeklyReport area={area} /> : <WebStudyDashboard area={area} />;
}

export default function WebApp() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route index element={<InitialWebPage />} />
          <Route element={<WebLayout />}>
            <Route path="/dashboard" element={<WebReportsPage />} />
            <Route path="/weekly" element={<WebReportsPage weekly />} />
            <Route path="/knowledge" element={<WebKnowledge />} />
            <Route path="/editals" element={<WebEditals />} />
            <Route path="/topics" element={<WebTopics />} />
            <Route path="/cycles" element={<WebCycles />} />
            <Route path="/cycle-guide" element={<WebCycleGuide />} />
            <Route path="/study" element={<WebStudy />} />
            <Route path="/history" element={<WebHistory />} />
          </Route>
          <Route path="*" element={<Navigate to="/study" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
