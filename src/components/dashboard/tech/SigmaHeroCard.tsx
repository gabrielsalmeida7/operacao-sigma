import { Link } from "react-router-dom";
import type {
  WebActivityItem,
  WebContestState,
  WebGamificationSummary,
  WebHabit,
  WebLifeArea,
  WebStudyArea,
  WebStudyCourse,
  WebStudyWeek,
} from "@/lib/web-study";

interface SigmaHeroCardProps {
  area: WebStudyArea;
  report: WebStudyWeek;
  contests: WebContestState;
  courses: WebStudyCourse[];
  gamification: WebGamificationSummary | undefined;
  lifeAreas: WebLifeArea[];
  habits: WebHabit[];
  activity: WebActivityItem[];
}

function formatHours(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h > 0 ? `${h}h${m > 0 ? `${m}m` : ""}` : `${m}m`;
}

export function SigmaHeroCard({
  area,
  report,
  contests,
  courses,
  gamification,
  lifeAreas,
  habits,
  activity,
}: SigmaHeroCardProps) {
  const todayStats = report.days.find((d) => d.date === report.today) ?? {
    seconds: 0,
    sessions: 0,
    questions: 0,
    correct: 0,
    mocks: 0,
  };
  const activeHabits = habits.filter((h) => h.isActive);
  const habitsDoneToday = activeHabits.filter((h) => h.completedToday).length;

  const goalSec = Math.max(60, report.dailyGoalMin * 60);
  const studyRatio = Math.min(1, todayStats.seconds / goalSec);
  const habitRatio = activeHabits.length > 0 ? habitsDoneToday / activeHabits.length : studyRatio;
  const questionRatio = Math.min(1, todayStats.questions / 20);
  const dayScore = Math.round(studyRatio * 55 + habitRatio * 25 + questionRatio * 20);

  const cycleBlocks = contests.cycle?.blocks.length ?? 0;
  const completedBlocks = contests.cycle?.completedBlockNumbers.length ?? 0;
  const cyclePct = cycleBlocks > 0 ? Math.round((completedBlocks * 100) / cycleBlocks) : 0;

  const completedCourses = courses.filter((c) => c.status === "completed").length;
  const coursePct = courses.length > 0 ? Math.round((completedCourses * 100) / courses.length) : 0;

  // Race bars
  const raceBars =
    area === "concurso"
      ? contests.subjects
          .filter((s) => s.isInCycle)
          .slice(0, 4)
          .map((s, idx) => {
            const pct = s.theoryComplete
              ? 100
              : s.pdfsTotal > 0
                ? Math.min(100, Math.round((s.pdfsCurrent * 100) / s.pdfsTotal))
                : 0;
            const palette = ["#10b981", "#f59e0b", "#38bdf8", "#a78bfa"];
            return { label: s.name, pct, color: palette[idx % palette.length] };
          })
      : courses.slice(0, 4).map((c, idx) => {
          const pct = c.status === "completed" ? 100 : c.status === "active" ? 50 : c.status === "available" ? 15 : 0;
          const palette = ["#10b981", "#38bdf8", "#a78bfa", "#f59e0b"];
          return { label: `${c.code} · ${c.name}`, pct, color: palette[idx % palette.length] };
        });

  const ringCirc = 2 * Math.PI * 36;
  const ringOffset = ringCirc * (1 - dayScore / 100);

  // Radial Life Areas Wheel SVG
  const activeAreas = lifeAreas.filter((a) => a.isActive).slice(0, 8);
  const wheelAvg =
    activeAreas.length > 0
      ? Math.round(activeAreas.reduce((sum, a) => sum + a.score, 0) / activeAreas.length)
      : 0;
  const cx = 130;
  const cy = 130;
  const r0 = 32;
  const R = 98;
  const pt = (r: number, ang: number) => `${(cx + r * Math.cos(ang)).toFixed(1)} ${(cy + r * Math.sin(ang)).toFixed(1)}`;

  const tickerItems =
    activity.length > 0
      ? activity.slice(0, 6).map((a) => `${a.title} · ${a.detail}`)
      : [
          `Nível ${gamification?.level ?? 1} · ${(gamification?.totalXp ?? 0).toLocaleString("pt-BR")} XP`,
          `Streak atual: ${gamification?.currentStreak ?? 0} dias`,
          `Meta diária: ${report.dailyGoalMin} min`,
        ];

  return (
    <section className="sigma-tech-card sigma-hero p-6 pb-0">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-end">
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 rounded-lg border border-primary/35 bg-primary/10 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-primary">
            <span className="h-2 w-2 rounded-full bg-primary shadow-[0_0_10px_hsl(var(--primary))]" />
            OPERAÇÃO SIGMA · {area === "concurso" ? "CONCURSOS::ATRF" : "SIGMA_2.0::DEV"}
          </div>

          <div className="flex flex-wrap items-end gap-4">
            <span className="text-6xl font-extrabold leading-none tracking-tighter text-primary sm:text-7xl">
              {report.today.slice(0, 4)}
            </span>
            <div className="pb-1">
              <p className="text-lg font-extrabold tracking-wide">SIGMA // OS</p>
              <p className="text-[11px] uppercase tracking-widest text-muted-foreground">
                um bloco de foco por vez · {gamification?.name ?? "Operador"}
              </p>
            </div>
          </div>

          {raceBars.length > 0 && (
            <div className="grid gap-3 pt-1 sm:grid-cols-2">
              {raceBars.map((bar) => (
                <div key={bar.label} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <span className="truncate">{bar.label}</span>
                    <span className="tabular-nums" style={{ color: bar.color }}>
                      {bar.pct}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-secondary/70">
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{ width: `${Math.max(4, bar.pct)}%`, backgroundColor: bar.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 4 Stat Tiles */}
        <div className="grid grid-cols-2 gap-2.5">
          <Link
            to={area === "concurso" ? "/cycles" : "/knowledge"}
            className="rounded-2xl border border-primary/45 bg-gradient-to-br from-primary/20 to-primary/5 p-3.5 transition-transform hover:-translate-y-0.5"
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
              {area === "concurso" ? "CICLO_ATUAL" : "TRILHA_DEV"}
            </span>
            <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-primary">
              {area === "concurso" ? `${cyclePct}%` : `${coursePct}%`}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {area === "concurso"
                ? `${completedBlocks}/${cycleBlocks || 12} blocos · V${contests.cycle?.currentLap ?? 1}`
                : `${completedCourses}/${courses.length} módulos`}
            </p>
          </Link>

          <Link
            to="/missions"
            className="rounded-2xl border border-border bg-secondary/35 p-3.5 transition-transform hover:-translate-y-0.5 hover:border-primary/40"
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">STREAK</span>
            <p className="mt-1.5 text-2xl font-extrabold tabular-nums">{gamification?.currentStreak ?? 0}d</p>
            <p className="mt-1 text-[11px] text-muted-foreground">recorde: {gamification?.bestStreak ?? 0}d</p>
          </Link>

          <Link
            to="/history"
            className="rounded-2xl border border-border bg-secondary/35 p-3.5 transition-transform hover:-translate-y-0.5 hover:border-primary/40"
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">SEMANA</span>
            <p className="mt-1.5 text-2xl font-extrabold tabular-nums">{formatHours(report.current.seconds)}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {report.current.questions.toLocaleString("pt-BR")} questões
            </p>
          </Link>

          <Link
            to="/achievements"
            className="rounded-2xl border border-border bg-secondary/35 p-3.5 transition-transform hover:-translate-y-0.5 hover:border-primary/40"
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">NÍVEL</span>
            <p className="mt-1.5 text-2xl font-extrabold tabular-nums">Nv {gamification?.level ?? 1}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {(gamification?.totalXp ?? 0).toLocaleString("pt-BR")} XP
            </p>
          </Link>
        </div>
      </div>

      {/* Lower Hero: Scorecard + Life Wheel */}
      <div className="mt-6 grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
        {/* Scorecard */}
        <div className="flex flex-col justify-between rounded-2xl border border-primary/30 bg-background/70 p-4">
          <div>
            <div className="flex items-center gap-4">
              <div className="relative h-20 w-20 shrink-0">
                <svg viewBox="0 0 88 88" className="h-full w-full -rotate-90">
                  <circle cx="44" cy="44" r="36" fill="none" stroke="hsl(var(--primary) / 0.15)" strokeWidth="8" />
                  <circle
                    cx="44"
                    cy="44"
                    r="36"
                    fill="none"
                    stroke="hsl(var(--primary))"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringOffset}
                    className="transition-all duration-700"
                  />
                </svg>
                <div className="absolute inset-0 grid place-items-center text-center">
                  <div>
                    <span className="text-lg font-extrabold tabular-nums">{dayScore}%</span>
                    <span className="block text-[9px] uppercase text-muted-foreground">HOJE</span>
                  </div>
                </div>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-primary">SCORECARD_HOJE</p>
                <p className="mt-0.5 text-sm font-bold">
                  {dayScore >= 100 ? "Dia perfeito!" : dayScore >= 60 ? "Ritmo forte." : "Empilhe o próximo bloco."}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {report.todayGoalRemainingSec === 0
                    ? "Meta diária batida!"
                    : `Faltam ${formatHours(report.todayGoalRemainingSec)} p/ meta`}
                </p>
              </div>
            </div>

            <div className="mt-3.5 space-y-1.5 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-border bg-secondary/35 px-3 py-2">
                <span>Meta diária ({report.dailyGoalMin}m)</span>
                <span className="font-bold tabular-nums text-primary">{formatHours(todayStats.seconds)}</span>
              </div>
              <Link
                to="/habits"
                className="flex items-center justify-between rounded-xl border border-border bg-secondary/35 px-3 py-2 hover:border-primary/40"
              >
                <span>Hábitos hoje</span>
                <span className="font-bold tabular-nums">
                  {habitsDoneToday}/{activeHabits.length}
                </span>
              </Link>
              <div className="flex items-center justify-between rounded-xl border border-border bg-secondary/35 px-3 py-2">
                <span>Questões hoje</span>
                <span className="font-bold tabular-nums">{todayStats.questions}</span>
              </div>
            </div>
          </div>

          <div className="mt-4 border-t border-border pt-3">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span className="font-bold text-foreground">NÍVEL {gamification?.level ?? 1}</span>
              <span className="tabular-nums">
                {gamification?.levelCurrentXp ?? 0}/{gamification?.levelRequiredXp ?? 100} XP
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-primary/15">
              <div
                className="h-full rounded-full bg-primary transition-all duration-700"
                style={{ width: `${gamification?.levelPercent ?? 0}%` }}
              />
            </div>
          </div>
        </div>

        {/* Life Areas Wheel */}
        <div className="rounded-2xl border border-border bg-background/55 p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-primary">RADAR_EQUILÍBRIO</p>
              <p className="text-sm font-bold">Áreas da Operação (7 dias)</p>
            </div>
            <Link
              to="/life-areas"
              className="rounded-lg border border-border bg-secondary/50 px-2.5 py-1 text-[11px] font-bold hover:border-primary/40 hover:text-primary"
            >
              Média {wheelAvg}% · Gerenciar →
            </Link>
          </div>

          <div className="grid items-center gap-4 sm:grid-cols-[230px_minmax(0,1fr)]">
            <svg viewBox="0 0 260 260" className="mx-auto w-full max-w-[230px] overflow-visible">
              {[25, 50, 75, 100].map((level) => (
                <circle
                  key={level}
                  cx={cx}
                  cy={cy}
                  r={r0 + ((R - r0) * level) / 100}
                  fill="none"
                  stroke="hsl(var(--border))"
                  strokeDasharray="2 4"
                />
              ))}
              {activeAreas.map((a, idx) => {
                const span = (Math.PI * 2) / Math.max(1, activeAreas.length);
                const a0 = -Math.PI / 2 + idx * span + 0.04;
                const a1 = -Math.PI / 2 + (idx + 1) * span - 0.04;
                const val = Math.max(10, a.score);
                const r = r0 + ((R - r0) * val) / 100;
                const largeArc = a1 - a0 > Math.PI ? 1 : 0;
                const d = `M${pt(r0, a0)} L${pt(r, a0)} A${r.toFixed(1)} ${r.toFixed(1)} 0 ${largeArc} 1 ${pt(r, a1)} L${pt(r0, a1)} A${r0} ${r0} 0 ${largeArc} 0 ${pt(r0, a0)} Z`;
                return (
                  <path
                    key={a.id}
                    d={d}
                    fill={a.color}
                    fillOpacity={0.72}
                    stroke={a.color}
                    strokeWidth={1.5}
                  />
                );
              })}
              <circle cx={cx} cy={cy} r={r0 - 2} fill="hsl(var(--card))" stroke="hsl(var(--primary))" strokeWidth={1.5} />
              <text x={cx} y={cy - 2} textAnchor="middle" fill="hsl(var(--foreground))" fontSize="14" fontWeight="800">
                {wheelAvg}%
              </text>
              <text x={cx} y={cy + 11} textAnchor="middle" fill="hsl(var(--muted-foreground))" fontSize="7.5">
                SCORE
              </text>
            </svg>

            <div className="space-y-2">
              {activeAreas.map((a) => (
                <div key={a.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 truncate">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: a.color }} />
                      <span className="truncate">{a.name}</span>
                    </span>
                    <span className="font-bold tabular-nums" style={{ color: a.color }}>
                      {a.score}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary/70">
                    <div className="h-full rounded-full" style={{ width: `${Math.max(4, a.score)}%`, backgroundColor: a.color }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Ticker */}
      <div className="-mx-6 mt-5 overflow-hidden whitespace-nowrap border-t border-border bg-primary/5 py-2.5 text-xs text-muted-foreground">
        <div className="sigma-ticker-track">
          {tickerItems.map((text, i) => (
            <span key={i} className="inline-flex items-center gap-2">
              <span className="text-primary">◆</span> {text}
            </span>
          ))}
        </div>
        <div className="sigma-ticker-track" aria-hidden="true">
          {tickerItems.map((text, i) => (
            <span key={i} className="inline-flex items-center gap-2">
              <span className="text-primary">◆</span> {text}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
