import { useState } from "react";
import { BrowserRouter, Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Activity, BookOpen, ChartColumn, Download, FileText, FolderKanban, Gift, GitBranch, History, Layers, LayoutDashboard, MoreHorizontal, RefreshCw, Repeat, Settings, Sparkles, Swords, Target, Timer, Trophy, WifiOff, X } from "lucide-react";
import { usePwaStatus } from "@/hooks/usePwaStatus";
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
  const navigate = useNavigate();
  const pwa = usePwaStatus();
  const [moreOpen, setMoreOpen] = useState(false);
  const [installDismissed, setInstallDismissed] = useState(false);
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

  const homeTarget = activeContext === "concurso" ? "/dashboard?area=concurso" : "/dashboard";
  const studyTarget = activeContext === "concurso" ? "/study?area=concurso" : "/study";
  const mobilePrimaryPaths = ["/dashboard", "/cycles", "/study", "/habits"];
  const isSecondaryMobileRoute = !mobilePrimaryPaths.some((p) => pathname === p);
  const activeSessionUrl = study.data?.active
    ? "/study?" + new URLSearchParams({ area: study.data.active.area, modo: study.data.active.mode }).toString()
    : null;

  return (
    <div className="min-h-[100dvh] text-foreground md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
      {/* Desktop Sidebar */}
      <aside className="hidden flex-col border-r border-border bg-sigma-panel/95 md:sticky md:top-0 md:flex md:h-screen md:self-start md:overflow-y-auto">
        <div className="flex items-center gap-3 border-b border-border px-5 py-5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-primary/40 bg-primary/15 text-base font-extrabold text-primary shadow-[0_0_20px_-6px_hsl(var(--primary))]">
            Σ
          </span>
          <div>
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground">Operação</p>
            <p className="text-sm font-extrabold tracking-tight">SIGMA</p>
          </div>
        </div>
        <div role="group" aria-label="Área de estudo" className="grid gap-1.5 px-4 pt-4">
          <Link className={cn("rounded-xl border border-border px-3 py-2 text-xs font-bold transition-colors", activeContext === "dev" && "border-primary/45 bg-primary/15 text-primary")} to={areaDestination(false)} aria-current={activeContext === "dev" ? "true" : undefined}>SIGMA_2.0::DEV</Link>
          <Link className={cn("rounded-xl border border-border px-3 py-2 text-xs font-bold transition-colors", activeContext === "concurso" && "border-primary/45 bg-primary/15 text-primary")} to={areaDestination(true)} aria-current={activeContext === "concurso" ? "true" : undefined}>CONCURSOS::ANPD</Link>
          <Link className={cn("rounded-xl border border-border px-3 py-2 text-xs font-bold transition-colors", activeContext === "personal" && "border-primary/45 bg-primary/15 text-primary")} to="/habits" aria-current={activeContext === "personal" ? "true" : undefined}>PERSONAL::DEV</Link>
        </div>
        <nav aria-label="Menu principal" className="mt-3 flex flex-1 flex-col gap-1 p-3">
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
        {activeSessionUrl && <Link className="mx-4 mb-3 block rounded-xl border border-primary/40 bg-primary/10 px-3 py-2 text-xs font-bold text-primary hover:bg-primary/20" to={activeSessionUrl}>● Sessão em andamento</Link>}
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

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 border-b border-border bg-sigma-panel/95 px-4 pb-2.5 pt-[calc(0.65rem+env(safe-area-inset-top))] backdrop-blur md:hidden">
        <div className="flex items-center justify-between gap-2">
          <Link to={homeTarget} className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-primary/40 bg-primary/15 text-sm font-extrabold text-primary">
              Σ
            </span>
            <div>
              <p className="text-[9px] uppercase tracking-widest leading-none text-muted-foreground">Operação</p>
              <p className="mt-0.5 text-sm font-extrabold leading-none tracking-tight">SIGMA</p>
            </div>
          </Link>

          <div className="flex items-center gap-1.5">
            <span
              title={pwa.isOnline ? "Conectado ao servidor" : "Sem conexão com o servidor"}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 font-mono text-[10px] font-semibold text-muted-foreground"
            >
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  pwa.isOnline
                    ? "bg-primary shadow-[0_0_8px_hsl(var(--primary))]"
                    : "bg-amber-400 shadow-[0_0_8px_#fbbf24]",
                )}
              />
              {pwa.isOnline ? "TS" : "OFF"}
            </span>
            {pwa.canInstall && (
              <button
                type="button"
                onClick={() => void pwa.promptInstall()}
                className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[10px] font-bold text-primary-foreground"
              >
                <Download className="h-3 w-3" aria-hidden />
                PWA
              </button>
            )}
          </div>
        </div>

        {/* Seletor rápido de contexto no mobile */}
        <div role="group" aria-label="Área de estudo mobile" className="mt-2.5 grid grid-cols-3 gap-1.5">
          <Link
            to={areaDestination(false)}
            className={cn(
              "rounded-lg border border-border px-2 py-1.5 text-center font-mono text-[10px] font-bold transition-colors",
              activeContext === "dev" ? "border-primary/45 bg-primary/15 text-primary" : "text-muted-foreground",
            )}
          >
            SIGMA 2.0
          </Link>
          <Link
            to={areaDestination(true)}
            className={cn(
              "rounded-lg border border-border px-2 py-1.5 text-center font-mono text-[10px] font-bold transition-colors",
              activeContext === "concurso" ? "border-primary/45 bg-primary/15 text-primary" : "text-muted-foreground",
            )}
          >
            ANPD
          </Link>
          <Link
            to="/habits"
            className={cn(
              "rounded-lg border border-border px-2 py-1.5 text-center font-mono text-[10px] font-bold transition-colors",
              activeContext === "personal" ? "border-primary/45 bg-primary/15 text-primary" : "text-muted-foreground",
            )}
          >
            PESSOAL
          </Link>
        </div>
      </header>

      <div className="flex min-w-0 flex-col">
        {/* Offline Banner */}
        {!pwa.isOnline && (
          <div className="flex items-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-300">
            <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden />
            Sem conexão com o servidor Tailscale. Reconecte para sincronizar.
          </div>
        )}

        {/* PWA Install Banner (desktop/mobile quando disponível) */}
        {pwa.canInstall && !installDismissed && (
          <div className="flex items-center justify-between gap-2 border-b border-primary/30 bg-primary/10 px-4 py-2 text-xs text-emerald-200">
            <span className="flex items-center gap-2">
              <Download className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
              Instalar <strong>Operação Sigma</strong> na tela inicial
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void pwa.promptInstall()}
                className="rounded-md bg-primary px-2.5 py-1 text-[11px] font-bold text-primary-foreground"
              >
                Instalar
              </button>
              <button
                type="button"
                onClick={() => setInstallDismissed(true)}
                aria-label="Dispensar"
                className="rounded-md p-1 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          </div>
        )}

        {/* Active Session Mini Bar (Mobile) */}
        {activeSessionUrl && pathname !== "/study" && (
          <Link
            to={activeSessionUrl}
            className="flex items-center justify-between border-b border-primary/30 bg-primary/15 px-4 py-2 text-xs font-semibold text-primary md:hidden"
          >
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
              Sessão em andamento
            </span>
            <span className="font-mono text-[11px]">Abrir timer →</span>
          </Link>
        )}

        <main className="mx-auto w-full max-w-7xl min-w-0 px-4 pb-24 pt-5 sm:px-6 md:py-7">
          {study.isPending ? <p role="status" className="text-muted-foreground">Carregando estudos…</p>
            : study.isError ? (
              <div role="alert" className="space-y-3">
                <p>{study.error.message}</p>
                <Button variant="outline" onClick={() => void study.refetch()}>Tentar novamente</Button>
              </div>
            ) : <Outlet context={study.data} />}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navegação mobile"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-border bg-sigma-panel/95 px-1 pb-[calc(0.45rem+env(safe-area-inset-bottom))] pt-1.5 backdrop-blur md:hidden"
      >
        <Link
          to={homeTarget}
          className={cn(
            "relative flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-lg px-1 py-1 text-[10px] font-semibold transition-colors",
            pathname === "/dashboard" ? "text-primary" : "text-muted-foreground",
          )}
        >
          {pathname === "/dashboard" && <span className="absolute -top-1.5 h-0.5 w-6 rounded-b-full bg-primary" />}
          <LayoutDashboard className="h-5 w-5" aria-hidden />
          <span>Hoje</span>
        </Link>

        <Link
          to="/cycles"
          className={cn(
            "relative flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-lg px-1 py-1 text-[10px] font-semibold transition-colors",
            pathname === "/cycles" ? "text-primary" : "text-muted-foreground",
          )}
        >
          {pathname === "/cycles" && <span className="absolute -top-1.5 h-0.5 w-6 rounded-b-full bg-primary" />}
          <RefreshCw className="h-5 w-5" aria-hidden />
          <span>Ciclo</span>
        </Link>

        <Link
          to={studyTarget}
          className={cn(
            "relative flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-lg px-1 py-1 text-[10px] font-semibold transition-colors",
            pathname === "/study" ? "text-primary" : "text-muted-foreground",
          )}
        >
          {pathname === "/study" && <span className="absolute -top-1.5 h-0.5 w-6 rounded-b-full bg-primary" />}
          <Timer className="h-5 w-5" aria-hidden />
          <span>Estudo</span>
        </Link>

        <Link
          to="/habits"
          className={cn(
            "relative flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-lg px-1 py-1 text-[10px] font-semibold transition-colors",
            pathname === "/habits" ? "text-primary" : "text-muted-foreground",
          )}
        >
          {pathname === "/habits" && <span className="absolute -top-1.5 h-0.5 w-6 rounded-b-full bg-primary" />}
          <Repeat className="h-5 w-5" aria-hidden />
          <span>Hábitos</span>
        </Link>

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className={cn(
            "relative flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-lg px-1 py-1 text-[10px] font-semibold transition-colors",
            moreOpen || isSecondaryMobileRoute ? "text-primary" : "text-muted-foreground",
          )}
        >
          {(moreOpen || isSecondaryMobileRoute) && <span className="absolute -top-1.5 h-0.5 w-6 rounded-b-full bg-primary" />}
          <MoreHorizontal className="h-5 w-5" aria-hidden />
          <span>Mais</span>
        </button>
      </nav>

      {/* Mobile "Mais" Bottom Sheet */}
      {moreOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/70 backdrop-blur-sm md:hidden"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="max-h-[84dvh] w-full overflow-y-auto rounded-t-2xl border-t border-border bg-sigma-panel px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-border" />
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold">Menu Operação Sigma</h2>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="rounded-md border border-border px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground"
              >
                Fechar
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <p className="mb-2 font-mono text-[10px] font-bold uppercase tracking-widest text-primary">
                  SIGMA_2.0::DEV
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {pages.map(({ path, label, icon: Icon }) => (
                    <button
                      key={`dev-${path}`}
                      type="button"
                      onClick={() => { setMoreOpen(false); navigate(path); }}
                      className="flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-left text-xs font-semibold text-foreground hover:bg-accent"
                    >
                      <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                      <span className="truncate">{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 font-mono text-[10px] font-bold uppercase tracking-widest text-primary">
                  CONCURSOS::ANPD
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {contestPages.map(({ path, label, icon: Icon }) => (
                    <button
                      key={`anpd-${path}`}
                      type="button"
                      onClick={() => {
                        setMoreOpen(false);
                        navigate(areaPaths.includes(path) ? path + "?area=concurso" : path);
                      }}
                      className="flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-left text-xs font-semibold text-foreground hover:bg-accent"
                    >
                      <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                      <span className="truncate">{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 font-mono text-[10px] font-bold uppercase tracking-widest text-primary">
                  PERSONAL::DEV
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {personalPages.map(({ path, label, icon: Icon }) => (
                    <button
                      key={`pers-${path}`}
                      type="button"
                      onClick={() => { setMoreOpen(false); navigate(path); }}
                      className="flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-left text-xs font-semibold text-foreground hover:bg-accent"
                    >
                      <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                      <span className="truncate">{label}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => { setMoreOpen(false); navigate("/settings"); }}
                    className="flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-left text-xs font-semibold text-foreground hover:bg-accent"
                  >
                    <Settings className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                    <span className="truncate">Configurações</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
                <div>
                  <p className="text-xs font-semibold">
                    PWA · {pwa.isStandalone ? "Instalado" : "Modo Navegador"}
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                    {pwa.isOnline ? "Servidor Tailscale conectado" : "Offline — aguardando conexão"}
                  </p>
                </div>
                {pwa.canInstall && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      void pwa.promptInstall();
                    }}
                    className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground"
                  >
                    Instalar
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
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
