import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  requestWebStudy,
  WEB_STUDY_QUERY,
  type WebContestSubject,
  type WebStudyWeek,
} from "@/lib/web-study";

interface DailyBoostsRowProps {
  report: WebStudyWeek;
  subjects: WebContestSubject[];
}

const WATER_GOAL = 8;

export function DailyBoostsRow({ report, subjects }: DailyBoostsRowProps) {
  const queryClient = useQueryClient();
  const todayStats = report.days.find((d) => d.date === report.today) ?? {
    questions: 0,
    correct: 0,
  };

  const [subjectId, setSubjectId] = useState<string>(() => (subjects[0] ? String(subjects[0].id) : ""));
  const [customResolved, setCustomResolved] = useState("");
  const [customCorrect, setCustomCorrect] = useState("");
  const [gateAlert, setGateAlert] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!subjectId && subjects[0]) {
      setSubjectId(String(subjects[0].id));
    }
  }, [subjectId, subjects]);

  const waterKey = `sigma.water.${report.today}`;
  const [water, setWater] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(waterKey) ?? 0) || 0;
    } catch {
      return 0;
    }
  });
  const [breathing, setBreathing] = useState(false);

  const addWater = () => {
    const next = water >= WATER_GOAL ? 0 : water + 1;
    setWater(next);
    try {
      localStorage.setItem(waterKey, String(next));
    } catch {
      // ignore storage errors
    }
  };

  const questionMutation = useMutation({
    mutationFn: ({ resolved, correct }: { resolved: number; correct: number }) =>
      requestWebStudy("/questions", {
        disciplineId: Number(subjectId),
        resolved,
        correct,
        topicId: null,
        segment: null,
        mock: false,
        entryId: crypto.randomUUID(),
      }),
    onSuccess: (_data, vars) => {
      const pct = Math.round((vars.correct * 100) / Math.max(1, vars.resolved));
      const subName = subjects.find((s) => String(s.id) === subjectId)?.name ?? "Matéria";
      if (pct < 70) {
        setGateAlert(`${subName} (${pct}%) < 70%`);
        setFeedback(`⚠ ${vars.resolved} questões (${pct}%) — atenção ao Gate de 70%!`);
      } else {
        setGateAlert(null);
        setFeedback(`✓ +${vars.resolved} questões (${vars.correct} certas · ${pct}%)`);
      }
      setCustomResolved("");
      setCustomCorrect("");
      void queryClient.invalidateQueries({ queryKey: WEB_STUDY_QUERY });
      window.setTimeout(() => setFeedback(null), 4000);
    },
  });

  function submitQuestions(resolved: number, correctOpt: number | null) {
    if (!subjectId || resolved <= 0) return;
    const correct = correctOpt !== null ? Math.min(resolved, Math.max(0, correctOpt)) : Math.round(resolved * 0.8);
    questionMutation.mutate({ resolved, correct });
  }

  const qGoal = 30;
  const qCirc = 2 * Math.PI * 44;
  const qOffset = qCirc * (1 - Math.min(1, todayStats.questions / qGoal));
  const accPct = todayStats.questions > 0 ? Math.round((todayStats.correct * 100) / todayStats.questions) : 0;

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {/* BOOST 01: QUESTÕES HOJE (com input personalizado + acertos + Gate 70%) */}
      <section className="sigma-tech-card flex flex-col justify-between p-5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-primary">BOOST_01 // QUESTÕES</p>
              <h3 className="mt-0.5 text-base font-bold">Questões Hoje</h3>
            </div>
            <span className="rounded-lg border border-primary/35 bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary tabular-nums">
              {todayStats.questions > 0 ? `${accPct}% acerto` : "Meta 30"}
            </span>
          </div>

          {subjects.length > 0 && (
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              aria-label="Matéria das questões"
              className="mt-3 w-full rounded-lg border border-border bg-secondary/40 px-2.5 py-1.5 text-xs font-bold outline-none focus:border-primary"
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id} className="bg-card text-foreground">
                  {s.name}
                </option>
              ))}
            </select>
          )}

          <div className="mt-3 grid grid-cols-[104px_minmax(0,1fr)] items-center gap-3">
            <div className="relative h-[104px] w-[104px]">
              <svg viewBox="0 0 104 104" className="h-full w-full -rotate-90">
                <circle cx="52" cy="52" r="44" fill="none" stroke="hsl(var(--secondary))" strokeWidth="8" />
                <circle
                  cx="52"
                  cy="52"
                  r="44"
                  fill="none"
                  stroke="hsl(var(--primary))"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={qCirc}
                  strokeDashoffset={qOffset}
                  className="transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 grid place-content-center text-center">
                <span className="text-xl font-extrabold tabular-nums">{todayStats.questions}</span>
                <span className="text-[10px] text-muted-foreground">de {qGoal}</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-1.5">
                {[5, 10, 15, 20].map((qty) => (
                  <button
                    key={qty}
                    type="button"
                    disabled={!subjectId || questionMutation.isPending}
                    onClick={() => submitQuestions(qty, null)}
                    className="h-8 rounded-lg border border-primary/35 bg-primary/10 text-xs font-extrabold transition-colors hover:bg-primary/20 disabled:opacity-40"
                  >
                    +{qty}
                  </button>
                ))}
              </div>
              <form
                className="flex gap-1.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  const resolved = Number.parseInt(customResolved, 10);
                  if (!resolved || resolved <= 0) return;
                  const correct = customCorrect.trim() !== "" ? Number.parseInt(customCorrect, 10) : null;
                  submitQuestions(resolved, Number.isNaN(correct as number) ? null : correct);
                }}
              >
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={customResolved}
                  onChange={(e) => setCustomResolved(e.target.value)}
                  placeholder="Feitas"
                  className="w-full min-w-0 rounded-lg border border-border bg-secondary/40 px-2 py-1.5 text-xs font-bold outline-none focus:border-primary"
                />
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={customCorrect}
                  onChange={(e) => setCustomCorrect(e.target.value)}
                  placeholder="Certas"
                  className="w-full min-w-0 rounded-lg border border-border bg-secondary/40 px-2 py-1.5 text-xs font-bold outline-none focus:border-primary"
                />
                <button
                  type="submit"
                  disabled={!subjectId || questionMutation.isPending}
                  className="shrink-0 rounded-lg bg-primary px-2.5 text-xs font-extrabold text-primary-foreground hover:brightness-110 disabled:opacity-40"
                >
                  +
                </button>
              </form>
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5 text-[11px]">
          {questionMutation.isError ? (
            <span className="text-destructive">{questionMutation.error.message}</span>
          ) : feedback ? (
            <span className={gateAlert ? "font-bold text-rose-300" : "font-bold text-primary"}>{feedback}</span>
          ) : gateAlert ? (
            <span className="font-bold text-rose-300">⚠ Gate &lt;70%: {gateAlert}</span>
          ) : (
            <>
              <span className="text-muted-foreground">Gate TQR: ≥ 70%</span>
              <span className="font-bold text-primary tabular-nums">
                {todayStats.correct}/{todayStats.questions} certas
              </span>
            </>
          )}
        </div>
      </section>

      {/* BOOST 02: HIDRATAÇÃO & FOCO */}
      <section className="sigma-tech-card flex flex-col justify-between p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-primary">BOOST_02 // HIDRATAÇÃO</p>
            <h3 className="mt-0.5 text-base font-bold">Água & Foco</h3>
          </div>
          <span className="rounded-lg border border-border bg-secondary/60 px-2 py-0.5 text-[11px] font-bold tabular-nums">
            {water}/{WATER_GOAL} copos
          </span>
        </div>

        <div className="mt-4 grid grid-cols-[84px_minmax(0,1fr)] items-center gap-4">
          <button
            type="button"
            onClick={addWater}
            title="Clique para adicionar +1 copo"
            className="relative h-28 w-[84px] overflow-hidden rounded-xl rounded-b-2xl border-2 border-border bg-secondary/30"
          >
            <div
              className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-sky-600 to-sky-400 transition-all duration-500"
              style={{ height: `${Math.min(100, (water / WATER_GOAL) * 100)}%` }}
            />
            <span className="relative z-10 text-sm font-extrabold drop-shadow">+1</span>
          </button>

          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Toque no tanque para registrar hidratação durante os blocos de estudo.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: WATER_GOAL }, (_, i) => (
                <span
                  key={i}
                  className={`h-4 w-3 rounded border transition-colors ${
                    i < water ? "border-sky-400 bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.6)]" : "border-border"
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* BOOST 03: RESET MENTAL */}
      <section className="sigma-tech-card flex flex-col justify-between p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-primary">BOOST_03 // RESET</p>
            <h3 className="mt-0.5 text-base font-bold">Pausa Ativa</h3>
          </div>
          <span className="rounded-lg border border-border bg-secondary/60 px-2 py-0.5 text-[11px] font-bold">
            2 min
          </span>
        </div>

        <div className="mt-4 grid grid-cols-[104px_minmax(0,1fr)] items-center gap-4">
          <button
            type="button"
            onClick={() => setBreathing((v) => !v)}
            className="relative grid h-[104px] w-[104px] place-items-center rounded-full"
          >
            <span
              className={`absolute inset-2 rounded-full bg-gradient-to-br from-emerald-200 via-primary to-primary/40 shadow-[0_0_32px_hsl(var(--primary)/0.55)] transition-transform ${
                breathing ? "sigma-breathe-on" : ""
              }`}
            />
            <span className="relative z-10 text-center text-[11px] font-extrabold leading-tight text-primary-foreground">
              {breathing ? "INSPIRE\n4s · 4s" : "INICIAR\nRESET"}
            </span>
          </button>

          <p className="text-xs text-muted-foreground">
            {breathing
              ? "Acompanhe o pulso: 4s inspirando, 4s expirando. Clique para encerrar."
              : "Respiração guiada 4-4 entre blocos TQR ou Pomodoro para restaurar o foco cognitivo."}
          </p>
        </div>
      </section>
    </div>
  );
}
