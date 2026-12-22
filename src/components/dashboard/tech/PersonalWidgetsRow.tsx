import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  requestWebStudy,
  WEB_STUDY_QUERY,
  type WebFutureProjection,
  type WebHabit,
} from "@/lib/web-study";

interface PersonalWidgetsRowProps {
  habits: WebHabit[];
  future: WebFutureProjection | undefined;
}

const dayShort = new Intl.DateTimeFormat("pt-BR", { weekday: "narrow", timeZone: "UTC" });

export function PersonalWidgetsRow({ habits, future }: PersonalWidgetsRowProps) {
  const queryClient = useQueryClient();

  const toggleHabitMutation = useMutation({
    mutationFn: ({ id, date }: { id: number; date: string }) =>
      requestWebStudy<WebHabit[]>(`/habits/${id}/toggle`, { date }),
    onSuccess: (next) => {
      queryClient.setQueryData([...WEB_STUDY_QUERY, "habits"], next);
      void queryClient.invalidateQueries({ queryKey: [...WEB_STUDY_QUERY, "gamification"] });
      void queryClient.invalidateQueries({ queryKey: [...WEB_STUDY_QUERY, "life-areas"] });
    },
  });

  const activeHabits = habits.filter((h) => h.isActive).slice(0, 4);
  const doneToday = activeHabits.filter((h) => h.completedToday).length;

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* HÁBITOS DA SEMANA */}
      <section className="sigma-tech-card p-5 lg:col-span-7">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-primary">ROTINA_DIÁRIA</p>
            <h3 className="mt-0.5 text-lg font-bold">Hábitos da Semana</h3>
          </div>
          <Link
            to="/habits"
            className="rounded-lg border border-border bg-secondary/50 px-2.5 py-1 text-[11px] font-bold hover:border-primary/40 hover:text-primary"
          >
            {doneToday}/{activeHabits.length} hoje · Gerenciar →
          </Link>
        </div>

        {activeHabits.length === 0 ? (
          <p className="mt-4 text-xs text-muted-foreground">
            Nenhum hábito cadastrado.{" "}
            <Link to="/habits" className="text-primary hover:underline">
              Criar primeiro hábito →
            </Link>
          </p>
        ) : (
          <div className="mt-4 divide-y divide-border">
            {activeHabits.map((habit) => (
              <div key={habit.id} className="py-3 first:pt-0 last:pb-0">
                <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-bold">{habit.title}</span>
                  <span className="shrink-0 font-bold text-primary">🔥 {habit.currentStreak}d</span>
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {habit.last7Days.map((day) => {
                    const lbl = dayShort.format(new Date(`${day.date}T00:00:00Z`)).toUpperCase();
                    return (
                      <button
                        key={day.date}
                        type="button"
                        disabled={toggleHabitMutation.isPending}
                        onClick={() => toggleHabitMutation.mutate({ id: habit.id, date: day.date })}
                        className={`h-8 rounded-lg border text-[11px] font-extrabold transition-colors ${
                          day.done
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-secondary/30 text-muted-foreground hover:border-primary/40"
                        }`}
                      >
                        {day.done ? "✓" : lbl}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* MEU FUTURO */}
      <section className="sigma-tech-card flex flex-col justify-between bg-gradient-to-tr from-primary/10 via-card to-card p-5 lg:col-span-5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-primary">MEU_FUTURO</p>
              <h3 className="mt-0.5 text-lg font-bold">{future?.targetLabel ?? "Projeção Estratégica"}</h3>
            </div>
            <span className="rounded-lg border border-primary/35 bg-primary/10 px-2.5 py-1 text-[11px] font-bold text-primary tabular-nums">
              {future ? `${future.daysRemaining}d` : "✦"}
            </span>
          </div>

          <p className="mt-3 rounded-xl border border-dashed border-border bg-secondary/35 p-3.5 text-xs leading-relaxed text-muted-foreground">
            {future?.motivationalText ?? "Configure sua data alvo em Configurações ou selecione um edital para projetar suas horas e questões."}
          </p>

          {future && (
            <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl border border-border bg-secondary/35 p-3">
                <span className="text-[10px] uppercase text-muted-foreground">Horas projetadas</span>
                <p className="mt-1 text-xl font-extrabold text-primary tabular-nums">
                  {future.projectedHours.toLocaleString("pt-BR")}h
                </p>
              </div>
              <div className="rounded-xl border border-border bg-secondary/35 p-3">
                <span className="text-[10px] uppercase text-muted-foreground">Questões projetadas</span>
                <p className="mt-1 text-xl font-extrabold text-primary tabular-nums">
                  {future.projectedQuestions.toLocaleString("pt-BR")}
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="mt-4">
          <Button asChild variant="outline" size="sm">
            <Link to="/future">Abrir projeção completa →</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
