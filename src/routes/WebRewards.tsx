import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Gift, Plus, Trash2, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requestWebStudy, WEB_STUDY_QUERY, type WebRewardsPayload } from "@/lib/web-study";

const panel = "space-y-4 rounded-lg border border-border bg-card p-5";

export function WebRewards() {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [xpCost, setXpCost] = useState("100");
  const [showForm, setShowForm] = useState(false);

  const rewardsQuery = useQuery({
    queryKey: [...WEB_STUDY_QUERY, "rewards"],
    queryFn: () => requestWebStudy<WebRewardsPayload>("/rewards"),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      requestWebStudy<WebRewardsPayload>("/rewards", {
        title: title.trim(),
        description: description.trim() || null,
        xpCost: Number.parseInt(xpCost, 10) || 100,
      }),
    onSuccess: (next) => {
      queryClient.setQueryData([...WEB_STUDY_QUERY, "rewards"], next);
      setTitle("");
      setDescription("");
      setXpCost("100");
      setShowForm(false);
    },
  });

  const redeemMutation = useMutation({
    mutationFn: (id: number) => requestWebStudy<WebRewardsPayload>(`/rewards/${id}/redeem`, {}),
    onSuccess: (next) => {
      queryClient.setQueryData([...WEB_STUDY_QUERY, "rewards"], next);
      void queryClient.invalidateQueries({ queryKey: [...WEB_STUDY_QUERY, "gamification"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => requestWebStudy<WebRewardsPayload>(`/rewards/${id}/delete`, {}),
    onSuccess: (next) => {
      queryClient.setQueryData([...WEB_STUDY_QUERY, "rewards"], next);
    },
  });

  if (rewardsQuery.isPending) return <p role="status" className="text-muted-foreground">Carregando loja…</p>;
  if (rewardsQuery.isError) return <p role="alert" className="text-destructive">{rewardsQuery.error.message}</p>;

  const { availableXp, totalXp, spentXp, rewards, redemptions } = rewardsQuery.data;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-muted-foreground">Gamificação</p>
          <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight">
            <Gift className="h-7 w-7 text-primary" aria-hidden />
            Loja de Recompensas
          </h1>
          <p className="mt-1 font-mono text-sm text-muted-foreground">
            Saldo disponível: <strong className="text-primary">{availableXp.toLocaleString("pt-BR")} XP</strong>
            {" · "}Total ganho: {totalXp.toLocaleString("pt-BR")} XP
            {" · "}Gasto: {spentXp.toLocaleString("pt-BR")} XP
          </p>
        </div>
        <Button onClick={() => setShowForm((v) => !v)}>
          <Plus className="mr-2 h-4 w-4" aria-hidden />
          Nova recompensa
        </Button>
      </header>

      {showForm && (
        <form
          className={panel}
          onSubmit={(event) => {
            event.preventDefault();
            if (title.trim()) createMutation.mutate();
          }}
        >
          <h2 className="text-lg font-semibold">Criar recompensa</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="reward-title">Título</Label>
              <Input id="reward-title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={100} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reward-desc">Descrição (opcional)</Label>
              <Input id="reward-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reward-cost">Custo (XP)</Label>
              <Input id="reward-cost" type="number" min={10} max={100000} value={xpCost} onChange={(e) => setXpCost(e.target.value)} required />
            </div>
          </div>
          {createMutation.isError && <p role="alert" className="text-sm text-destructive">{createMutation.error.message}</p>}
          <div className="flex gap-2">
            <Button type="submit" disabled={createMutation.isPending}>{createMutation.isPending ? "Salvando…" : "Salvar"}</Button>
            <Button type="button" variant="outline" onClick={() => setShowForm(false)}>Cancelar</Button>
          </div>
        </form>
      )}

      {redeemMutation.isError && <p role="alert" className="text-sm text-destructive">{redeemMutation.error.message}</p>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rewards.map((reward) => {
          const canAfford = availableXp >= reward.xpCost;
          return (
            <section key={reward.id} className="flex flex-col justify-between gap-4 rounded-lg border border-border bg-card p-5">
              <div className="space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-semibold">{reward.title}</h2>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (window.confirm(`Remover "${reward.title}" da loja?`)) deleteMutation.mutate(reward.id);
                    }}
                    aria-label={`Remover ${reward.title}`}
                  >
                    <Trash2 className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </div>
                {reward.description && <p className="text-xs text-muted-foreground">{reward.description}</p>}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 font-mono text-sm font-semibold text-primary">
                  <Zap className="h-4 w-4" aria-hidden />
                  {reward.xpCost} XP
                </span>
                <Button
                  size="sm"
                  disabled={!canAfford || redeemMutation.isPending}
                  onClick={() => redeemMutation.mutate(reward.id)}
                >
                  {canAfford ? "Resgatar" : "XP insuficiente"}
                </Button>
              </div>
            </section>
          );
        })}
      </div>

      {redemptions.length > 0 && (
        <section className={panel}>
          <h2 className="text-lg font-semibold">Resgates recentes</h2>
          <ul className="divide-y divide-border text-sm">
            {redemptions.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                <span>{item.title}</span>
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  -{item.xpSpent} XP · {new Date(item.redeemedAt).toLocaleDateString("pt-BR")}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
