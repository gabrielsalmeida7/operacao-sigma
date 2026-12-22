import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Calendar, Clock, Sparkles } from "lucide-react";
import { Label } from "@/components/ui/label";
import { requestWebStudy, WEB_STUDY_QUERY, type WebFutureProjection } from "@/lib/web-study";

const panel = "space-y-4 rounded-lg border border-border bg-card p-5";

export function WebFuture() {
  const queryClient = useQueryClient();

  const futureQuery = useQuery({
    queryKey: [...WEB_STUDY_QUERY, "future"],
    queryFn: () => requestWebStudy<WebFutureProjection>("/future"),
  });

  const targetMutation = useMutation({
    mutationFn: (editalId: number | null) => requestWebStudy<WebFutureProjection>("/future/target", { editalId }),
    onSuccess: (next) => {
      queryClient.setQueryData([...WEB_STUDY_QUERY, "future"], next);
    },
  });

  if (futureQuery.isPending) return <p role="status" className="text-muted-foreground">Calculando projeções…</p>;
  if (futureQuery.isError) return <p role="alert" className="text-destructive">{futureQuery.error.message}</p>;

  const data = futureQuery.data;

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <p className="text-xs uppercase tracking-widest text-muted-foreground">Projeção Estratégica</p>
        <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight">
          <Sparkles className="h-7 w-7 text-primary" aria-hidden />
          {data.userName} do Futuro
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground">{data.motivationalText}</p>
      </header>

      <section className={panel}>
        <div className="max-w-sm space-y-1.5">
          <Label htmlFor="future-target">Projetar até</Label>
          <select
            id="future-target"
            value={data.selectedEditalId ? String(data.selectedEditalId) : ""}
            disabled={targetMutation.isPending}
            onChange={(e) => targetMutation.mutate(e.target.value ? Number(e.target.value) : null)}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            <option value="">Data alvo das Configurações</option>
            {data.editals.map((edital) => (
              <option key={edital.id} value={edital.id}>
                {edital.name} ({edital.examDate.split("-").reverse().join("/")})
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="space-y-4 rounded-lg border border-primary/30 bg-primary/5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Calendar className="h-5 w-5 text-primary" aria-hidden />
            {data.targetLabel} — {data.targetDate.split("-").reverse().join("/")}
          </h2>
          <span className="rounded-full bg-primary/15 px-3 py-1 font-mono text-xs font-semibold text-primary">
            {data.daysRemaining} dias restantes
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-border bg-card p-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Clock className="h-4 w-4" aria-hidden />
              Horas projetadas
            </div>
            <p className="mt-2 font-mono text-4xl font-bold text-primary tabular-nums">
              {data.projectedHours.toLocaleString("pt-BR")}h
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Atual: {data.currentTotalHours}h · Média (30d): {data.avgMinutesPerDay} min/dia
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <BookOpen className="h-4 w-4" aria-hidden />
              Questões projetadas
            </div>
            <p className="mt-2 font-mono text-4xl font-bold text-primary tabular-nums">
              {data.projectedQuestions.toLocaleString("pt-BR")}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Atual: {data.currentTotalQuestions.toLocaleString("pt-BR")} · Média (30d): {data.avgQuestionsPerDay}/dia
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
