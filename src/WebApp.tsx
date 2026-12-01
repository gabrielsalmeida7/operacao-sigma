import { useEffect, useState } from "react";
import { BrowserRouter, Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useOutletContext, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BookOpen, GitBranch, History, Shield, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StudyMaterials } from "@/components/study/StudyMaterials";
import { ProgrammingCurriculumView } from "@/components/knowledge/ProgrammingCurriculum";
import { cn, formatDuration } from "@/lib/utils";
import type { WebStudyState } from "@/lib/web-study";

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const studyKey = ["web-study"] as const;
const pages = [
  { path: "/knowledge", label: "Conhecimento", icon: GitBranch },
  { path: "/study", label: "Estudo", icon: Timer },
  { path: "/history", label: "Histórico", icon: History },
];
const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

async function request<T>(path: string, body?: object): Promise<T> {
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

function WebLayout() {
  const study = useQuery({ queryKey: studyKey, queryFn: () => request<WebStudyState>("") });
  return (
    <div className="min-h-screen bg-background text-foreground md:grid md:grid-cols-[14rem_minmax(0,1fr)]">
      <aside className="border-b border-border bg-sigma-panel md:sticky md:top-0 md:h-screen md:self-start md:border-b-0 md:border-r">
        <div className="flex items-center gap-3 px-4 pt-4 md:px-5 md:pt-6">
          <Shield className="h-6 w-6 shrink-0 text-primary" aria-hidden />
          <div><p className="font-semibold">Operação Sigma</p><p className="text-sm text-muted-foreground">Programação</p></div>
        </div>
        <nav aria-label="Menu principal" className="flex flex-wrap gap-1 p-3 md:mt-5 md:grid">
          {pages.map(({ path, label, icon: Icon }) => (
            <NavLink key={path} to={path} className={({ isActive }) => cn(
              "flex items-center gap-2 rounded-md px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isActive ? "bg-primary/15 font-medium text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}>
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>
        {study.data?.active && <Link className="mx-4 mb-4 block text-sm text-primary hover:underline md:mt-4" to="/study">Sessão em andamento</Link>}
      </aside>
      <main className="mx-auto w-full max-w-6xl min-w-0 px-4 py-6 sm:px-6 md:py-8">
        {study.isPending ? <p role="status" className="text-muted-foreground">Carregando Programação…</p>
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
  return <Navigate to={hash === "#historico" ? "/history" : "/study"} replace />;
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
  const { active, courses } = useOutletContext<WebStudyState>();
  const client = useQueryClient();
  const [search, setSearch] = useSearchParams();
  const [clock, setClock] = useState(Date.now);
  const choice = search.get("disciplina") ?? "CS101";
  const course = courses.find(({ code }) => code === (active?.courseCode ?? choice))
    ?? courses.find((item) => item.status !== "locked");
  const elapsed = active ? Math.max(0, Math.floor((clock - Date.parse(active.startedAt)) / 1000)) : 0;

  useEffect(() => {
    if (!active) return;
    const interval = window.setInterval(() => setClock(Date.now()), 500);
    return () => window.clearInterval(interval);
  }, [active]);

  const session = useMutation({
    mutationFn: async (action: { id: number } | { code: string }) => {
      if ("id" in action) await request("/sessions/" + action.id + "/finish", {});
      else await request("/sessions", { code: action.code });
    },
    onSettled: () => client.invalidateQueries({ queryKey: studyKey }),
  });

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Estudo</h1>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <section aria-labelledby="web-clock-heading" className="space-y-5 rounded-lg border border-border bg-card p-5 xl:col-start-1 xl:row-start-1">
          <h2 id="web-clock-heading" className="flex items-center gap-2 font-semibold"><BookOpen className="h-5 w-5 text-primary" aria-hidden /> Cronômetro</h2>
          <div className="space-y-2">
            <label className="block text-sm font-medium" htmlFor="web-course">Disciplina</label>
            <select id="web-course" value={course?.code ?? ""} disabled={Boolean(active) || session.isPending} onChange={(event) => {
              setSearch({ disciplina: event.target.value }, { replace: true });
            }} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {courses.map((item) => <option key={item.code} value={item.code} disabled={item.status === "locked"}>
                {item.name}{item.status === "locked" ? " · Bloqueada" : ""}
              </option>)}
            </select>
          </div>
          {course?.status === "locked" && <p className="text-sm text-muted-foreground">Conclua {course.missing.join(", ")} para liberar esta disciplina.</p>}
          <div className="text-center">
            <p className="font-mono text-4xl tabular-nums text-primary">{formatDuration(elapsed)}</p>
            <p className="mt-2 text-sm text-muted-foreground" role="status">{active ? "Sessão em andamento" : "Pronto para iniciar"}</p>
          </div>
          {session.error && <p role="alert" className="text-sm text-destructive">{session.error.message}</p>}
          <div className="flex justify-center">
            {active
              ? <Button disabled={session.isPending} onClick={() => session.mutate({ id: active.id })}>Finalizar sessão</Button>
              : <Button disabled={!course || course.status === "locked" || session.isPending} onClick={() => course && session.mutate({ code: course.code })}>Iniciar sessão</Button>}
          </div>
        </section>
        {course && <StudyMaterials key={course.code} code={course.code} name={course.name} />}
      </div>
    </div>
  );
}

function WebHistory() {
  const { courses, history } = useOutletContext<WebStudyState>();
  return (
    <section aria-labelledby="web-history-heading" className="space-y-4">
      <h1 id="web-history-heading" className="text-3xl font-bold tracking-tight">Histórico de sessões</h1>
      {history.length === 0
        ? <div className="space-y-3 rounded-lg border border-border bg-card p-5">
            <p className="text-sm text-muted-foreground">As sessões finalizadas aparecem aqui.</p>
            <Button asChild variant="outline"><Link to="/study">Ir para Estudo</Link></Button>
          </div>
        : <ul className="divide-y divide-border rounded-lg border border-border bg-card">
            {history.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
              <div><p className="font-medium">{courses.find(({ code }) => code === item.courseCode)?.name ?? item.courseCode}</p>
                <time className="text-sm text-muted-foreground" dateTime={item.startedAt}>{dateFormat.format(new Date(item.startedAt))}</time></div>
              <span className="font-mono text-sm tabular-nums">{formatDuration(item.durationSec)}</span>
            </li>)}
          </ul>}
    </section>
  );
}

export default function WebApp() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route index element={<InitialWebPage />} />
          <Route element={<WebLayout />}>
            <Route path="/knowledge" element={<WebKnowledge />} />
            <Route path="/study" element={<WebStudy />} />
            <Route path="/history" element={<WebHistory />} />
          </Route>
          <Route path="*" element={<Navigate to="/study" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
