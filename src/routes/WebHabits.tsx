import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Flame, Pencil, Plus, Repeat, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { requestWebStudy, WEB_STUDY_QUERY, type WebHabit, type WebLifeArea } from "@/lib/web-study";

const panel = "space-y-4 rounded-lg border border-border bg-card p-5";
const dayLabel = new Intl.DateTimeFormat("pt-BR", { weekday: "narrow", timeZone: "UTC" });

export function WebHabits() {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [lifeAreaId, setLifeAreaId] = useState("");
  const [xpReward, setXpReward] = useState("20");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);

  const habitsQuery = useQuery({
    queryKey: [...WEB_STUDY_QUERY, "habits"],
    queryFn: () => requestWebStudy<WebHabit[]>("/habits"),
  });

  const areasQuery = useQuery({
    queryKey: [...WEB_STUDY_QUERY, "life-areas"],
    queryFn: () => requestWebStudy<WebLifeArea[]>("/life-areas"),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        title: title.trim(),
        description: description.trim() || null,
        lifeAreaId: lifeAreaId ? Number(lifeAreaId) : null,
        xpReward: Number.parseInt(xpReward, 10) || 20,
      };
      return editingId
        ? requestWebStudy<WebHabit[]>(`/habits/${editingId}`, payload)
        : requestWebStudy<WebHabit[]>("/habits", payload);
    },
    onSuccess: (next) => {
      queryClient.setQueryData([...WEB_STUDY_QUERY, "habits"], next);
      void queryClient.invalidateQueries({ queryKey: [...WEB_STUDY_QUERY, "life-areas"] });
      resetForm();
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, date }: { id: number; date: string }) =>
      requestWebStudy<WebHabit[]>(`/habits/${id}/toggle`, { date }),
    onSuccess: (next) => {
      queryClient.setQueryData([...WEB_STUDY_QUERY, "habits"], next);
      void queryClient.invalidateQueries({ queryKey: [...WEB_STUDY_QUERY, "life-areas"] });
      void queryClient.invalidateQueries({ queryKey: [...WEB_STUDY_QUERY, "activity"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => requestWebStudy<WebHabit[]>(`/habits/${id}/delete`, {}),
    onSuccess: (next) => {
      queryClient.setQueryData([...WEB_STUDY_QUERY, "habits"], next);
    },
  });

  function resetForm() {
    setTitle("");
    setDescription("");
    setLifeAreaId("");
    setXpReward("20");
    setEditingId(null);
    setShowForm(false);
  }

  function startEdit(habit: WebHabit) {
    setEditingId(habit.id);
    setTitle(habit.title);
    setDescription(habit.description ?? "");
    setLifeAreaId(habit.lifeAreaId ? String(habit.lifeAreaId) : "");
    setXpReward(String(habit.xpReward));
    setShowForm(true);
  }

  if (habitsQuery.isPending) return <p role="status" className="text-muted-foreground">Carregando hábitos…</p>;
  if (habitsQuery.isError) return <p role="alert" className="text-destructive">{habitsQuery.error.message}</p>;

  const habits = habitsQuery.data;
  const activeHabits = habits.filter((h) => h.isActive);
  const doneToday = activeHabits.filter((h) => h.completedToday).length;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-muted-foreground">Rotina Diária</p>
          <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight">
            <Repeat className="h-7 w-7 text-primary" aria-hidden />
            Hábitos
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {activeHabits.length > 0
              ? `${doneToday} de ${activeHabits.length} hábitos concluídos hoje.`
              : "Crie hábitos diários para acompanhar sua consistência na semana."}
          </p>
        </div>
        <Button onClick={() => { resetForm(); setShowForm(true); }}>
          <Plus className="mr-2 h-4 w-4" aria-hidden />
          Novo hábito
        </Button>
      </header>

      {showForm && (
        <form
          className={panel}
          onSubmit={(event) => {
            event.preventDefault();
            if (title.trim()) saveMutation.mutate();
          }}
        >
          <h2 className="text-lg font-semibold">{editingId ? "Editar hábito" : "Novo hábito"}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="habit-title">Nome</Label>
              <Input id="habit-title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={100} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="habit-desc">Descrição (opcional)</Label>
              <Input id="habit-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="habit-area">Área da vida</Label>
              <select
                id="habit-area"
                value={lifeAreaId}
                onChange={(e) => setLifeAreaId(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="">Sem área vinculada</option>
                {(areasQuery.data ?? []).filter((a) => a.isActive).map((area) => (
                  <option key={area.id} value={area.id}>{area.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="habit-xp">XP por dia</Label>
              <Input id="habit-xp" type="number" min={0} max={500} value={xpReward} onChange={(e) => setXpReward(e.target.value)} />
            </div>
          </div>
          {saveMutation.isError && <p role="alert" className="text-sm text-destructive">{saveMutation.error.message}</p>}
          <div className="flex gap-2">
            <Button type="submit" disabled={saveMutation.isPending}>{saveMutation.isPending ? "Salvando…" : "Salvar"}</Button>
            <Button type="button" variant="outline" onClick={resetForm}>Cancelar</Button>
          </div>
        </form>
      )}

      {habits.length === 0 ? (
        <section className={panel}>
          <p className="text-sm text-muted-foreground">Nenhum hábito cadastrado ainda.</p>
        </section>
      ) : (
        <div className="grid gap-4">
          {habits.map((habit) => (
            <section key={habit.id} className={panel}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold">{habit.title}</h2>
                    {habit.lifeAreaName && (
                      <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">
                        {habit.lifeAreaName}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">
                      <Flame className="h-3 w-3" aria-hidden />
                      {habit.currentStreak}d
                    </span>
                  </div>
                  {habit.description && <p className="text-xs text-muted-foreground">{habit.description}</p>}
                </div>
                <div className="flex items-center gap-1.5">
                  <Button variant="ghost" size="sm" onClick={() => startEdit(habit)} aria-label={`Editar ${habit.title}`}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (window.confirm(`Remover o hábito "${habit.title}"?`)) deleteMutation.mutate(habit.id);
                    }}
                    aria-label={`Remover ${habit.title}`}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-2">
                {habit.last7Days.map((day, index) => {
                  const isToday = index === habit.last7Days.length - 1;
                  const label = dayLabel.format(new Date(`${day.date}T00:00:00Z`)).toUpperCase();
                  return (
                    <button
                      key={day.date}
                      type="button"
                      disabled={toggleMutation.isPending}
                      onClick={() => toggleMutation.mutate({ id: habit.id, date: day.date })}
                      title={`${day.date.split("-").reverse().join("/")}${day.done ? " — Concluído" : ""}`}
                      className={cn(
                        "flex flex-col items-center justify-center rounded-md border py-2 text-xs font-medium transition-colors",
                        day.done
                          ? "border-primary bg-primary text-primary-foreground"
                          : isToday
                            ? "border-primary/60 bg-background text-foreground hover:bg-accent"
                            : "border-border bg-background/50 text-muted-foreground hover:bg-accent",
                      )}
                    >
                      <span>{label}</span>
                      <span className="mt-0.5 text-[10px] opacity-80">{day.done ? "✓" : day.date.slice(8)}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
