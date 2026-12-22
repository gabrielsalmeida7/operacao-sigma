import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Flame, Target, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requestWebStudy, WEB_STUDY_QUERY, type WebGamificationSummary, type WebMissionItem } from "@/lib/web-study";

const panel = "space-y-4 rounded-lg border border-border bg-card p-5";

export function WebMissions() {
  const queryClient = useQueryClient();

  const missionsQuery = useQuery({
    queryKey: [...WEB_STUDY_QUERY, "missions"],
    queryFn: () => requestWebStudy<WebMissionItem[]>("/missions"),
  });

  const gamificationQuery = useQuery({
    queryKey: [...WEB_STUDY_QUERY, "gamification"],
    queryFn: () => requestWebStudy<WebGamificationSummary>("/gamification"),
  });

  const claimMutation = useMutation({
    mutationFn: (id: number) => requestWebStudy<WebMissionItem[]>(`/missions/${id}/claim`, {}),
    onSuccess: (next) => {
      queryClient.setQueryData([...WEB_STUDY_QUERY, "missions"], next);
      void queryClient.invalidateQueries({ queryKey: [...WEB_STUDY_QUERY, "gamification"] });
      void queryClient.invalidateQueries({ queryKey: [...WEB_STUDY_QUERY, "rewards"] });
    },
  });

  if (missionsQuery.isPending) return <p role="status" className="text-muted-foreground">Carregando missões…</p>;
  if (missionsQuery.isError) return <p role="alert" className="text-destructive">{missionsQuery.error.message}</p>;

  const daily = missionsQuery.data.filter((m) => m.type === "DAILY");
  const weekly = missionsQuery.data.filter((m) => m.type === "WEEKLY");
  const g = gamificationQuery.data;

  function renderList(title: string, items: WebMissionItem[]) {
    return (
      <section className={panel}>
        <h2 className="text-lg font-semibold">{title}</h2>
        <div className="space-y-3">
          {items.map((mission) => {
            const pct = Math.min(100, Math.round((mission.current * 100) / Math.max(1, mission.target)));
            const unitLabel = mission.unit === "minutes" ? "min" : "questões";
            return (
              <div key={mission.id} className="space-y-2 rounded-md border border-border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium">{mission.title}</p>
                    <p className="font-mono text-xs text-muted-foreground tabular-nums">
                      {mission.current}/{mission.target} {unitLabel} · +{mission.xpReward} XP
                    </p>
                  </div>
                  {mission.rewarded ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2.5 py-1 text-xs font-medium text-primary">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                      Resgatada
                    </span>
                  ) : mission.completed ? (
                    <Button
                      size="sm"
                      disabled={claimMutation.isPending}
                      onClick={() => claimMutation.mutate(mission.id)}
                    >
                      Resgatar +{mission.xpReward} XP
                    </Button>
                  ) : (
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">{pct}%</span>
                  )}
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs uppercase tracking-widest text-muted-foreground">Gamificação</p>
        <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight">
          <Target className="h-7 w-7 text-primary" aria-hidden />
          Missões
        </h1>
      </header>

      {g && (
        <section className="grid gap-4 sm:grid-cols-3">
          <div className={panel}>
            <p className="text-xs text-muted-foreground">Nível atual</p>
            <p className="flex items-center gap-2 font-mono text-2xl font-bold text-primary">
              <Zap className="h-5 w-5" aria-hidden /> Nv {g.level}
            </p>
            <p className="font-mono text-xs text-muted-foreground">
              {g.levelCurrentXp}/{g.levelRequiredXp} XP ({g.levelPercent}%)
            </p>
          </div>
          <div className={panel}>
            <p className="text-xs text-muted-foreground">XP Total / Disponível</p>
            <p className="font-mono text-2xl font-bold tabular-nums">{g.totalXp.toLocaleString("pt-BR")} XP</p>
            <p className="font-mono text-xs text-muted-foreground">
              Saldo na loja: {g.availableXp.toLocaleString("pt-BR")} XP
            </p>
          </div>
          <div className={panel}>
            <p className="text-xs text-muted-foreground">Sequência</p>
            <p className="flex items-center gap-2 font-mono text-2xl font-bold text-amber-400">
              <Flame className="h-5 w-5" aria-hidden /> {g.currentStreak}d
            </p>
            <p className="font-mono text-xs text-muted-foreground">Recorde: {g.bestStreak} dias</p>
          </div>
        </section>
      )}

      {claimMutation.isError && <p role="alert" className="text-sm text-destructive">{claimMutation.error.message}</p>}

      <div className="grid gap-6 lg:grid-cols-2">
        {renderList("Missões diárias", daily)}
        {renderList("Missões semanais", weekly)}
      </div>
    </div>
  );
}
