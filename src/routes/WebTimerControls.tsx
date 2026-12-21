import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { POMODORO_PHASE_LABELS, POMODORO_PHASE_SECONDS } from "@/lib/gamification/pomodoro";
import { formatDuration } from "@/lib/utils";
import { requestWebStudy, WEB_STUDY_QUERY, type WebActiveStudySession } from "@/lib/web-study";
import { elapsedTimerMs } from "@/lib/web-timer";

export function useWebClock(serverNow: number, running: boolean) {
  const [clock, setClock] = useState(Date.now);
  const offset = useMemo(() => serverNow - Date.now(), [serverNow]);
  useEffect(() => {
    if (!running) return;
    const tick = window.setInterval(() => setClock(Date.now()), 250);
    return () => window.clearInterval(tick);
  }, [running]);
  return Math.max(serverNow, clock + offset);
}

export function WebPomodoro({ session, now }: { session: WebActiveStudySession; now: number }) {
  const client = useQueryClient();
  const phase = session.pomodoroPhase ?? "focus";
  const started = session.pomodoroStartedAt;
  const paused = session.pausedAt !== null;
  const remaining = Math.max(0, POMODORO_PHASE_SECONDS[phase] - Math.floor(
    started ? elapsedTimerMs(started, session.pausedAt, session.pausedMs, now) / 1000 : 0,
  ));
  const attempted = useRef<number | null>(null);
  const action = useMutation({
    mutationFn: (name: "start" | "advance" | "finish" | "pause" | "resume") => {
      const url = name === "pause" || name === "resume" ? "/sessions/" + session.id + "/timer" : "/pomodoro/" + session.id + "/phase";
      return requestWebStudy(url, { action: name, revision: session.revision });
    },
    onSettled: () => client.invalidateQueries({ queryKey: WEB_STUDY_QUERY }),
  });
  const { mutate, isPending } = action;
  const expired = Boolean(started) && remaining === 0 && !paused;
  useEffect(() => {
    if (!expired || isPending || attempted.current === session.revision) return;
    attempted.current = session.revision;
    mutate("advance");
  }, [expired, isPending, mutate, session.revision]);

  return <div className="space-y-4">
    <div className="space-y-1 text-center">
      <h3 className="font-semibold">{POMODORO_PHASE_LABELS[phase]}</h3>
      <p aria-label="Tempo restante" className="font-mono text-4xl tabular-nums text-primary">{formatDuration(remaining)}</p>
      <p role="status" className="text-sm text-muted-foreground">{paused ? "Fase pausada" : !started ? "Pronto para iniciar" : expired ? "Tempo encerrado" : "Fase em andamento"}</p>
      <p className="text-sm text-muted-foreground">{session.completedFocuses ?? 0} focos concluídos</p>
    </div>
    {action.error && <p role="alert" className="text-sm text-destructive">{action.error.message}</p>}
    <div className="flex flex-wrap justify-center gap-2">
      {!started ? <Button disabled={isPending} onClick={() => mutate("start")}>Iniciar {phase === "focus" ? "foco" : "pausa"}</Button>
        : expired ? <Button disabled={isPending} onClick={() => mutate("advance")}>Concluir fase</Button>
        : <Button variant="outline" disabled={isPending} onClick={() => mutate(paused ? "resume" : "pause")}>{paused ? "Retomar" : "Pausar"}</Button>}
      <Button variant="outline" disabled={isPending} onClick={() => mutate("finish")}>Encerrar Pomodoro</Button>
    </div>
  </div>;
}
