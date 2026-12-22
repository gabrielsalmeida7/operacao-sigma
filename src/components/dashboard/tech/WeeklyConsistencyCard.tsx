import { Link } from "react-router-dom";
import type { WebGamificationSummary, WebStudyArea, WebStudyWeek } from "@/lib/web-study";

interface WeeklyConsistencyCardProps {
  area: WebStudyArea;
  report: WebStudyWeek;
  gamification: WebGamificationSummary | undefined;
}

const dayLabels = ["SEG", "TER", "QUA", "QUI", "SEX", "SÁB", "DOM"];

export function WeeklyConsistencyCard({ area, report, gamification }: WeeklyConsistencyCardProps) {
  const goalSeconds = report.dailyGoalMin * 60;
  const suffix = area === "concurso" ? "?area=concurso" : "";

  return (
    <section className="sigma-tech-card flex flex-col justify-between p-5">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-primary">CONSISTÊNCIA</p>
            <h2 className="mt-1 text-xl font-bold">Esta Semana</h2>
          </div>
          <div className="flex items-center gap-2 text-right">
            <span className="text-4xl font-extrabold leading-none tabular-nums text-primary">
              {gamification?.currentStreak ?? 0}
            </span>
            <span className="text-[10px] leading-tight text-muted-foreground">
              dias de<br />streak 🔥
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-7 gap-1.5">
          {report.days.map((day, idx) => {
            const isToday = day.date === report.today;
            const isFuture = day.date > report.today;
            const metGoal = day.seconds >= goalSeconds;
            const hadActivity = day.seconds > 0 || day.questions > 0;
            return (
              <div key={day.date} className="flex flex-col items-center gap-1.5">
                <span className={`text-[10px] font-bold ${isToday ? "text-primary" : "text-muted-foreground"}`}>
                  {dayLabels[idx] ?? ""}
                </span>
                <div
                  title={`${day.date.split("-").reverse().join("/")} · ${Math.round(day.seconds / 60)} min`}
                  className={`grid h-10 w-10 place-items-center rounded-xl border text-xs font-extrabold tabular-nums transition-all ${
                    metGoal
                      ? "border-primary bg-primary text-primary-foreground shadow-[0_0_16px_-4px_hsl(var(--primary))]"
                      : hadActivity
                        ? "border-primary/50 bg-primary/15 text-primary"
                        : isToday
                          ? "border-primary/70 bg-secondary/40 text-foreground"
                          : isFuture
                            ? "border-border/50 bg-secondary/20 text-muted-foreground/40"
                            : "border-border bg-secondary/30 text-muted-foreground"
                  }`}
                >
                  {metGoal ? "✓" : day.date.slice(8)}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2.5 border-t border-border pt-4 text-xs">
          <div className="rounded-xl border border-border bg-secondary/30 p-3">
            <p className="text-[10px] uppercase text-muted-foreground">Dias na meta ({report.dailyGoalMin}m)</p>
            <p className="mt-1 text-lg font-extrabold tabular-nums text-primary">{report.goalDaysMet}/7</p>
          </div>
          <div className="rounded-xl border border-border bg-secondary/30 p-3">
            <p className="text-[10px] uppercase text-muted-foreground">Sessões semana</p>
            <p className="mt-1 text-lg font-extrabold tabular-nums">{report.current.sessions}</p>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
        <span>Recorde: {gamification?.bestStreak ?? 0} dias</span>
        <Link to={`/weekly${suffix}`} className="font-bold text-primary hover:underline">
          Relatório completo →
        </Link>
      </div>
    </section>
  );
}
