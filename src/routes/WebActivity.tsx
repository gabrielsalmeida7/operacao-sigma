import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, ClipboardList, Repeat, Swords, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requestWebStudy, WEB_STUDY_QUERY, type WebActivityItem } from "@/lib/web-study";

const dateTimeFormat = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Sao_Paulo",
});

type FilterKind = "all" | WebActivityItem["kind"];

function KindIcon({ kind }: { kind: WebActivityItem["kind"] }) {
  if (kind === "session") return <Timer className="h-4 w-4 text-sky-400" aria-hidden />;
  if (kind === "questions") return <ClipboardList className="h-4 w-4 text-primary" aria-hidden />;
  if (kind === "habit") return <Repeat className="h-4 w-4 text-emerald-400" aria-hidden />;
  return <Swords className="h-4 w-4 text-amber-400" aria-hidden />;
}

export function WebActivity() {
  const [filter, setFilter] = useState<FilterKind>("all");
  const query = useQuery({
    queryKey: [...WEB_STUDY_QUERY, "activity"],
    queryFn: () => requestWebStudy<WebActivityItem[]>("/activity?limit=60"),
  });

  if (query.isPending) return <p role="status" className="text-muted-foreground">Carregando feed de atividades…</p>;
  if (query.isError) return <p role="alert" className="text-destructive">{query.error.message}</p>;

  const visible = filter === "all" ? query.data : query.data.filter((item) => item.kind === filter);
  const filters: { id: FilterKind; label: string }[] = [
    { id: "all", label: "Tudo" },
    { id: "session", label: "Estudos" },
    { id: "questions", label: "Questões" },
    { id: "habit", label: "Hábitos" },
    { id: "quest", label: "Quests" },
  ];

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs uppercase tracking-widest text-muted-foreground">Linha do Tempo</p>
        <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight">
          <Activity className="h-7 w-7 text-primary" aria-hidden />
          Atividade Recente
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Histórico unificado das sessões de estudo, baterias de questões, hábitos e quests concluídas.
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <Button
            key={f.id}
            size="sm"
            variant={filter === f.id ? "secondary" : "outline"}
            onClick={() => setFilter(f.id)}
          >
            {f.label}
          </Button>
        ))}
      </div>

      {visible.length === 0 ? (
        <section className="rounded-lg border border-border bg-card p-5 text-sm text-muted-foreground">
          Nenhuma atividade registrada neste filtro ainda.
        </section>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {visible.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex items-start gap-3">
                <span className="mt-0.5"><KindIcon kind={item.kind} /></span>
                <div>
                  <p className="text-sm font-medium">{item.title}</p>
                  <p className="text-xs text-muted-foreground">{item.detail}</p>
                </div>
              </div>
              <time className="font-mono text-xs text-muted-foreground tabular-nums" dateTime={item.timestamp}>
                {dateTimeFormat.format(new Date(item.timestamp))}
              </time>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
