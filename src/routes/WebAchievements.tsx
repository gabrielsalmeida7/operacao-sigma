import { useQuery } from "@tanstack/react-query";
import { Lock, Trophy } from "lucide-react";
import { requestWebStudy, WEB_STUDY_QUERY, type WebAchievementItem } from "@/lib/web-study";

const CATEGORY_LABELS: Record<string, string> = {
  consistency: "Consistência (Streak)",
  questions: "Questões Resolvidas",
  hours: "Tempo de Estudo",
};

function formatTarget(category: string, value: number): string {
  if (category === "hours") return `${Math.round(value / 60)}h`;
  if (category === "consistency") return `${value}d`;
  return value.toLocaleString("pt-BR");
}

export function WebAchievements() {
  const query = useQuery({
    queryKey: [...WEB_STUDY_QUERY, "achievements"],
    queryFn: () => requestWebStudy<WebAchievementItem[]>("/achievements"),
  });

  if (query.isPending) return <p role="status" className="text-muted-foreground">Carregando conquistas…</p>;
  if (query.isError) return <p role="alert" className="text-destructive">{query.error.message}</p>;

  const achievements = query.data;
  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const categories = [...new Set(achievements.map((a) => a.category))];

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs uppercase tracking-widest text-muted-foreground">Gamificação</p>
        <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight">
          <Trophy className="h-7 w-7 text-primary" aria-hidden />
          Conquistas
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {unlockedCount} de {achievements.length} conquistas desbloqueadas.
        </p>
      </header>

      {categories.map((category) => (
        <section key={category} className="space-y-3">
          <h2 className="text-lg font-semibold">{CATEGORY_LABELS[category] ?? category}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {achievements
              .filter((a) => a.category === category)
              .map((ach) => {
                const pct = Math.min(100, Math.round((ach.progress * 100) / Math.max(1, ach.threshold)));
                return (
                  <div
                    key={ach.id}
                    className={`space-y-3 rounded-lg border p-4 ${
                      ach.unlocked ? "border-primary/40 bg-primary/5" : "border-border bg-card opacity-80"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">{ach.title}</p>
                        <p className="font-mono text-xs text-muted-foreground">+{ach.xpReward} XP</p>
                      </div>
                      {ach.unlocked ? (
                        <Trophy className="h-5 w-5 shrink-0 text-primary" aria-hidden />
                      ) : (
                        <Lock className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                      )}
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between font-mono text-xs text-muted-foreground tabular-nums">
                        <span>{formatTarget(ach.category, ach.progress)}</span>
                        <span>{formatTarget(ach.category, ach.threshold)}</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        </section>
      ))}
    </div>
  );
}
