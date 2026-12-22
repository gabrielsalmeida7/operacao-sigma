import { BrowserRouter, Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useOutletContext, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Activity, BookOpen, ChartColumn, FileText, FolderKanban, Gift, GitBranch, History, Layers, LayoutDashboard, RefreshCw, Repeat, Settings, Sparkles, Swords, Target, Timer, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StudyMaterials } from "@/components/study/StudyMaterials";
import { ProgrammingCurriculumView } from "@/components/knowledge/ProgrammingCurriculum";
import { cn, formatDuration } from "@/lib/utils";
import { contestCourseCode, requestWebStudy as request, WEB_STUDY_QUERY as studyKey, type WebStudyState } from "@/lib/web-study";
import { WebEditals, WebCycles, WebCycleGuide } from "@/routes/WebContests";
import { WebQuestionForm, WebTqr } from "@/routes/WebQuestions";
import { WebHistory } from "@/routes/WebHistory";
import { WebProgrammingProjectsPage } from "@/routes/WebProgrammingProjects";
import { WebPomodoro, useWebClock } from "@/routes/WebTimerControls";
import { POMODORO_PHASE_SECONDS } from "@/lib/gamification/pomodoro";
import { elapsedTimerMs } from "@/lib/web-timer";

import { WebContestSubjects } from "@/routes/WebContestManagement";
import { WebTopics } from "@/routes/WebTopics";
import { WebStudyDashboard, WebWeeklyReport } from "@/routes/WebStudyReports";
import { WebSettings } from "@/routes/WebSettings";
import { WebHabits } from "@/routes/WebHabits";
import { WebLifeAreas } from "@/routes/WebLifeAreas";
import { WebQuests } from "@/routes/WebQuests";
import { WebActivity } from "@/routes/WebActivity";
import { WebFuture } from "@/routes/WebFuture";
import { WebMissions } from "@/routes/WebMissions";
import { WebAchievements } from "@/routes/WebAchievements";
import { WebRewards } from "@/routes/WebRewards";

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const reportingPages = [
  { path: "/dashboard", label: "Painel de estudos", icon: LayoutDashboard },
  { path: "/weekly", label: "Relatório semanal", icon: ChartColumn },
];
const areaPaths = ["/dashboard", "/weekly", "/study", "/history"];

const personalPages = [
  { path: "/habits", label: "Hábitos", icon: Repeat },
  { path: "/quests", label: "Quests", icon: Swords },
  { path: "/life-areas", label: "Áreas da vida", icon: Layers },
  { path: "/missions", label: "Missões", icon: Target },
  { path: "/achievements", label: "Conquistas", icon: Trophy },
  { path: "/rewards", label: "Loja", icon: Gift },
  { path: "/activity", label: "Atividade", icon: Activity },
  { path: "/future", label: "Meu Futuro", icon: Sparkles },
];

const personalPathSet = new Set(personalPages.map((p) => p.path));

const pages = [
  ...reportingPages,
  { path: "/knowledge", label: "Conhecimento", icon: GitBranch },
  { path: "/projects", label: "Projetos", icon: FolderKanban },
  { path: "/study", label: "Estudo", icon: Timer },
  { path: "/history", label: "Histórico", icon: History },
];

const contestPages = [
  ...reportingPages,
  { path: "/editals", label: "Editais", icon: FileText },
  { path: "/cycles", label: "Ciclos", icon: RefreshCw },
  { path: "/subjects", label: "Matérias", icon: BookOpen },
  { path: "/topics", label: "Tópicos", icon: GitBranch },
  { path: "/cycle-guide", label: "Guia do Ciclo", icon: BookOpen },
  { path: "/study", label: "Estudo", icon: Timer },
  { path: "/history", label: "Histórico", icon: History },
];

function useContestArea() {
  const { pathname, search } = useLocation();
  return ["/editals", "/cycles", "/cycle-guide", "/topics", "/subjects"].includes(pathname)
    || (areaPaths.includes(pathname) && new URLSearchParams(search).get("area") === "concurso");
}

function WebLayout() {
  const contests = useContestArea();
  const { pathname, search } = useLocation();
  const isPersonal = personalPathSet.has(pathname);
  const activeContext = isPersonal ? "personal" : contests ? "concurso" : "dev";
  const reportPage = pathname === "/history" || reportingPages.some(({ path }) => path === pathname);
  function areaDestination(contest: boolean) {
    if (!reportPage) return contest ? "/dashboard?area=concurso" : "/dashboard";
    const params = new URLSearchParams(search);
    if (pathname === "/history" && contest !== contests) {
      params.delete("subject");
      params.delete("page");
    }
    if (contest) params.set("area", "concurso");
    else params.delete("area");
    return { pathname, search: params.toString() };
  }
  const visiblePages = activeContext === "personal" ? personalPages : activeContext === "concurso" ? contestPages : pages;
  const study = useQuery({ queryKey: studyKey, queryFn: () => request<WebStudyState>("") });
  return (
    <div className="min-h-screen text-foreground md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="flex flex-col border-b border-border bg-sigma-panel/95 md:sticky md:top-0 md:h-screen md:self-start md:overflow-y-auto md:border-b-0 md:border-r">
        <div className="flex items-center gap-3 border-b border-border px-4 py-4 md:px-5 md:py-5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-primary/40 bg-primary/15 text-base font-extrabold text-primary shadow-[0_0_20px_-6px_hsl(var(--primary))]">
            Σ
          </span>
          <div>
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground">Operação</p>
            <p className="text-sm font-extrabold tracking-tight">SIGMA</p>
          </div>
        </div>
        <div role="group" aria-label="Área de estudo" className="flex flex-wrap gap-1.5 px-4 pt-4 md:grid md:px-4">
          <Link className={cn("rounded-xl border border-border px-3 py-2 text-xs font-bold transition-colors", activeContext === "dev" && "border-primary/45 bg-primary/15 text-primary")} to={areaDestination(false)} aria-current={activeContext === "dev" ? "true" : undefined}>SIGMA_2.0::DEV</Link>
          <Link className={cn("rounded-xl border border-border px-3 py-2 text-xs font-bold transition-colors", activeContext === "concurso" && "border-primary/45 bg-primary/15 text-primary")} to={areaDestination(true)} aria-current={activeContext === "concurso" ? "true" : undefined}>CONCURSOS::ANPD</Link>
          <Link className={cn("rounded-xl border border-border px-3 py-2 text-xs font-bold transition-colors", activeContext === "personal" && "border-primary/45 bg-primary/15 text-primary")} to="/habits" aria-current={activeContext === "personal" ? "true" : undefined}>PERSONAL::DEV</Link>
        </div>
        <nav aria-label="Menu principal" className="flex flex-1 flex-wrap gap-1 p-3 md:mt-3 md:flex-col md:flex-nowrap">
          {visiblePages.map(({ path, label, icon: Icon }) => (
            <NavLink key={path} to={activeContext === "concurso" && areaPaths.includes(path) ? path + "?area=concurso" : path} className={({ isActive }) => cn(
              "flex items-center gap-2.5 rounded-xl border border-transparent px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isActive ? "border-primary/35 bg-primary/15 text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}>
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>
        {study.data?.active && <Link className="mx-4 mb-3 block rounded-xl border border-primary/40 bg-primary/10 px-3 py-2 text-xs font-bold text-primary hover:bg-primary/20" to={"/study?" + new URLSearchParams({ area: study.data.active.area, modo: study.data.active.mode }).toString()}>● Sessão em andamento</Link>}
        <div className="border-t border-border p-3">
          <NavLink to="/settings" className={({ isActive }) => cn(
            "flex items-center gap-2.5 rounded-xl border border-transparent px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            isActive ? "border-primary/35 bg-primary/15 text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground",
          )}>
            <Settings className="h-4 w-4 shrink-0" aria-hidden />
            Configurações
          </NavLink>
        </div>
      </aside>
      <main className="mx-auto w-full max-w-7xl min-w-0 px-4 py-6 sm:px-6 md:py-7">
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

function WebHistoryPage() {
  return <WebHistory area={useContestArea() ? "concurso" : "programacao"} />;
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
            <Route path="/projects" element={<WebProgrammingProjectsPage />} />
            <Route path="/knowledge" element={<WebKnowledge />} />
            <Route path="/editals" element={<WebEditals />} />
            <Route path="/subjects" element={<WebContestSubjects />} />
            <Route path="/topics" element={<WebTopics />} />
            <Route path="/cycles" element={<WebCycles />} />
            <Route path="/cycle-guide" element={<WebCycleGuide />} />
            <Route path="/study" element={<WebStudy />} />
            <Route path="/history" element={<WebHistoryPage />} />
            <Route path="/missions" element={<WebMissions />} />
            <Route path="/achievements" element={<WebAchievements />} />
            <Route path="/rewards" element={<WebRewards />} />
            <Route path="/habits" element={<WebHabits />} />
            <Route path="/quests" element={<WebQuests />} />
            <Route path="/life-areas" element={<WebLifeAreas />} />
            <Route path="/activity" element={<WebActivity />} />
            <Route path="/future" element={<WebFuture />} />
            <Route path="/settings" element={<WebSettings />} />
          </Route>
          <Route path="*" element={<Navigate to="/study" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
