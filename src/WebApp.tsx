import { useEffect, useState } from "react";
import { BrowserRouter } from "react-router-dom";
import { useMutation, useQuery, useQueryClient, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BookOpen, History, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StudyMaterials } from "@/components/study/StudyMaterials";
import { formatDuration } from "@/lib/utils";
import type { WebStudyState } from "@/lib/web-study";

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const studyKey = ["web-study"] as const;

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

function WebStudy() {
  const client = useQueryClient();
  const study = useQuery({ queryKey: studyKey, queryFn: () => request<WebStudyState>("") });
  const [choice, setChoice] = useState("CS101");
  const [clock, setClock] = useState(Date.now);
  const active = study.data?.active;
  const courses = study.data?.courses ?? [];
  const course = courses.find(({ code }) => code === (active?.courseCode ?? choice));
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
  const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-sigma-panel">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-2 font-semibold"><Shield className="h-5 w-5 text-primary" aria-hidden /> Operação Sigma</div>
          <nav aria-label="Navegação de estudo" className="flex gap-5 text-sm">
            <a className="hover:underline" href="#estudo">Estudo</a>
            <a className="hover:underline" href="#historico">Histórico</a>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-8 px-5 py-7 sm:py-10">
        <h1 className="text-3xl font-bold tracking-tight">Estudo · Programação</h1>
        {study.isPending && <p role="status" className="text-muted-foreground">Carregando o estudo…</p>}
        {study.isError && <div role="alert" className="space-y-3"><p>{study.error.message}</p><Button variant="outline" onClick={() => void study.refetch()}>Tentar novamente</Button></div>}
        {study.isSuccess && (
          <>
            <div id="estudo" className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
              <section aria-labelledby="web-clock-heading" className="space-y-5 rounded-lg border border-border bg-card p-5 lg:col-start-1 lg:row-start-1">
                <h2 id="web-clock-heading" className="flex items-center gap-2 font-semibold"><BookOpen className="h-5 w-5 text-primary" aria-hidden /> Cronômetro</h2>
                <div className="space-y-2">
                  <label className="block text-sm font-medium" htmlFor="web-course">Disciplina</label>
                  <select id="web-course" value={course?.code ?? ""} disabled={Boolean(active) || session.isPending} onChange={(event) => setChoice(event.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    {courses.map((item) => <option key={item.code} value={item.code} disabled={item.status === "locked"}>
                      {item.name}{item.status === "locked" ? " · Bloqueada" : ""}
                    </option>)}
                  </select>
                </div>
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
            <section id="historico" aria-labelledby="web-history-heading" className="space-y-3">
              <h2 id="web-history-heading" className="flex items-center gap-2 text-xl font-semibold"><History className="h-5 w-5 text-primary" aria-hidden /> Histórico de sessões</h2>
              {study.data.history.length === 0
                ? <p className="text-sm text-muted-foreground">As sessões finalizadas aparecem aqui.</p>
                : <ul className="divide-y divide-border rounded-lg border border-border bg-card">
                  {study.data.history.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
                    <div><p className="font-medium">{courses.find(({ code }) => code === item.courseCode)?.name ?? item.courseCode}</p>
                      <time className="text-sm text-muted-foreground" dateTime={item.startedAt}>{dateFormat.format(new Date(item.startedAt))}</time></div>
                    <span className="font-mono text-sm tabular-nums">{formatDuration(item.durationSec)}</span>
                  </li>)}
                </ul>}
            </section>
          </>
        )}
      </main>
    </div>
  );
}

export default function WebApp() {
  return <QueryClientProvider client={queryClient}><BrowserRouter><WebStudy /></BrowserRouter></QueryClientProvider>;
}
