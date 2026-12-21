import { useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDuration } from "@/lib/utils";
import { elapsedTimerMs } from "@/lib/web-timer";
import { useWebClock } from "@/routes/WebTimerControls";
import { SEGMENT_LABELS, TQR_ACCURACY_GATE } from "@/lib/study-cycles/constants";
import { TQR_PHASE_LABELS, TQR_PHASE_SECONDS, nextTqrPhase } from "@/lib/study-cycles/tqrSession";
import { requestWebStudy, WEB_STUDY_QUERY, type WebContestSubject, type WebQuestionEntry, type WebQuestionTopic, type WebStudyState } from "@/lib/web-study";

const panel = "space-y-4 rounded-lg border border-border bg-card p-4 sm:p-5";
const selectClass = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

function questionCounts(form: FormData) {
  return { resolved: Number(form.get("resolved")), correct: Number(form.get("correct")) };
}

function QuestionCounts({ prefix }: { prefix: string }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="space-y-1.5">
        <Label htmlFor={prefix + "-resolved"}>Resolvidas</Label>
        <Input id={prefix + "-resolved"} name="resolved" type="number" inputMode="numeric" min={1} max={10000} required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={prefix + "-correct"}>Corretas</Label>
        <Input id={prefix + "-correct"} name="correct" type="number" inputMode="numeric" min={0} max={10000} required />
      </div>
    </div>
  );
}

export function WebQuestionForm({ subject }: { subject: WebContestSubject }) {
  const client = useQueryClient();
  const topics = useQuery({ queryKey: [...WEB_STUDY_QUERY, "question-topics", subject.id],
    queryFn: () => requestWebStudy<WebQuestionTopic[]>("/questions/topics/" + subject.id),
  });
  const [topic, setTopic] = useState("");
  const [notice, setNotice] = useState("");
  const submission = useRef<{ fingerprint: string; id: string } | null>(null);
  const save = useMutation({
    mutationFn: (body: object) => requestWebStudy("/questions", body),
    onSuccess: () => client.invalidateQueries({ queryKey: WEB_STUDY_QUERY }),
  });

  function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const segment = fields.get("segment");
    const body = { ...questionCounts(fields), disciplineId: subject.id, topicId: topic ? Number(topic) : null,
      segment: segment ? Number(segment) : null, mock: fields.get("type") === "mock" };
    const fingerprint = JSON.stringify(body);
    if (submission.current?.fingerprint !== fingerprint) submission.current = { fingerprint, id: crypto.randomUUID() };
    setNotice("");
    save.mutate({ ...body, entryId: submission.current.id }, { onSuccess: () => {
      submission.current = null;
      form.reset();
      setTopic("");
      setNotice(body.mock ? "Simulado registrado." : "Questões registradas.");
    } });
  }

  return (
    <form className={panel} onSubmit={register} aria-labelledby="web-question-heading">
      <div className="space-y-1">
        <h2 id="web-question-heading" className="text-lg font-semibold">Registrar questões</h2>
        <p className="text-sm text-muted-foreground">{subject.name}</p>
      </div>
      <fieldset className="space-y-4" disabled={save.isPending}>
        <div className="space-y-1.5">
          <Label htmlFor="web-question-type">Tipo de registro</Label>
          <select id="web-question-type" name="type" className={selectClass}>
            <option value="questions">Questões</option><option value="mock">Simulado</option>
          </select>
        </div>
        {!!topics.data?.length && <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="web-question-topic">Tópico (opcional)</Label>
            <select id="web-question-topic" className={selectClass} value={topic} onChange={(event) => setTopic(event.target.value)}>
              <option value="">Sem tópico</option>
              {topics.data.map((item) => <option key={item.id} value={item.id}>{item.lessonCode} — {item.name}</option>)}
            </select>
          </div>
          {topic && <div className="space-y-1.5">
            <Label htmlFor="web-question-segment">Segmento (opcional)</Label>
            <select id="web-question-segment" name="segment" key={topic} className={selectClass}>
              <option value="">Sem segmento</option>
              {SEGMENT_LABELS.map((label, index) => <option key={label} value={index + 1}>{label}</option>)}
            </select>
          </div>}
        </div>}
        {topics.isPending && <p role="status" className="text-sm text-muted-foreground">Carregando tópicos…</p>}
        {topics.isError && <p className="text-sm text-muted-foreground">Tópicos indisponíveis. <button type="button" className="text-primary underline" onClick={() => void topics.refetch()}>Tentar novamente</button></p>}
        <QuestionCounts prefix="web-question" />
      </fieldset>
      {save.error && <p role="alert" className="text-sm text-destructive">{save.error.message}</p>}
      {notice && <p role="status" className="text-sm text-primary">{notice}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={save.isPending}>{save.isPending ? "Registrando…" : "Registrar resultado"}</Button>
        <Button asChild variant="ghost"><Link to="/history?area=concurso">Ver histórico</Link></Button>
      </div>
    </form>
  );
}

function materialLink(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

export function WebTqr({ state }: { state: WebStudyState }) {
  const { active, contests: { cycle }, tqr } = state;
  const client = useQueryClient();
  const paused = Boolean(active && active.pausedAt !== null);
  const clock = useWebClock(state.timerNow, Boolean(tqr && !paused));
  const [summary, setSummary] = useState<{ percent: number; passed: boolean; discipline: string } | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const block = cycle?.blocks.find((item) => item.blockNumber === cycle.currentBlockNumber);
  const subject = state.contests.subjects.find((item) => item.id === block?.disciplineId);
  const phase = tqr?.phase;
  const next = phase ? nextTqrPhase(phase) : null;
  const remaining = tqr && active ? Math.max(0, TQR_PHASE_SECONDS[tqr.phase] - Math.floor(
    elapsedTimerMs(tqr.phaseStartedAt, active.pausedAt, active.pausedMs - tqr.phasePauseBaseMs, clock) / 1000,
  )) : 0;
  const url = materialLink(tqr?.referenceUrl ?? null);
  const action = useMutation({
    mutationFn: ({ path, body }: { path: string; body: object }) =>
      requestWebStudy<{ percent: number; passed: boolean } | { sessionId: number } | { cancelled: boolean } | { phase: string } | { updated: boolean }>(path, body),
    onSettled: () => client.invalidateQueries({ queryKey: WEB_STUDY_QUERY }),
  });

  return (
    <section className={panel} aria-labelledby="web-tqr-heading">
      <h2 id="web-tqr-heading" className="text-lg font-semibold">Sessão TQR</h2>
      {action.error && <p role="alert" className="text-sm text-destructive">{action.error.message}</p>}
      {tqr ? <>
        <div className="space-y-2">
          <p className="font-medium">{tqr.disciplineName}</p>
          {tqr.topicName && <p className="text-sm text-muted-foreground">Aula {tqr.lessonCode} · {tqr.topicName}</p>}
          {url && <a className="inline-block text-sm text-primary underline" href={url} target="_blank" rel="noreferrer">Abrir material do tópico</a>}
        </div>
        <div className="space-y-1 rounded-md bg-background p-4">
          <h3 className="font-medium">{TQR_PHASE_LABELS[tqr.phase]}</h3>
          <p className="font-mono text-3xl tabular-nums text-primary" aria-label="Tempo restante">{formatDuration(remaining)}</p>
          {paused && <p role="status" className="text-sm text-muted-foreground">Fase pausada</p>}
          {remaining === 0 && <p className="text-sm text-muted-foreground">Tempo previsto encerrado.</p>}
        </div>
        {active && <Button type="button" variant="outline" disabled={action.isPending} onClick={() => action.mutate({
          path: "/sessions/" + active.id + "/timer",
          body: { action: paused ? "resume" : "pause", revision: active.revision },
        })}>{paused ? "Retomar" : "Pausar"}</Button>}
        {phase === "questions" ? (
          <form className="space-y-3" onSubmit={(event) => {
            event.preventDefault();
            action.mutate({ path: "/tqr/" + tqr.sessionId + "/finish", body: questionCounts(new FormData(event.currentTarget)) },
              { onSuccess: (result) => { if ("percent" in result) setSummary({ ...result, discipline: tqr.disciplineName }); setConfirmCancel(false); } });
          }}>
            <p className="text-sm text-muted-foreground">Registre o resultado para concluir o bloco. A meta é de {TQR_ACCURACY_GATE}% de acertos.</p>
            <QuestionCounts prefix="web-tqr" />
            <Button type="submit" disabled={action.isPending}>{action.isPending ? "Salvando…" : "Salvar resultado e concluir bloco"}</Button>
          </form>
        ) : next && next !== "done" && <Button disabled={action.isPending || paused} onClick={() => action.mutate({
          path: "/tqr/" + tqr.sessionId + "/phase", body: { phase },
        })}>Avançar para {TQR_PHASE_LABELS[next].toLocaleLowerCase("pt-BR")}</Button>}
        {confirmCancel ? <div className="space-y-2">
          <p className="text-sm text-muted-foreground">Cancelar esta sessão e manter o bloco pendente?</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="destructive" disabled={action.isPending} onClick={() => action.mutate({
              path: "/tqr/" + tqr.sessionId + "/cancel", body: {},
            }, { onSuccess: () => setConfirmCancel(false) })}>Confirmar cancelamento</Button>
            <Button variant="ghost" onClick={() => setConfirmCancel(false)}>Continuar sessão</Button>
          </div>
        </div> : <Button variant="ghost" disabled={action.isPending} onClick={() => setConfirmCancel(true)}>Cancelar TQR</Button>}
      </> : <>
        {summary && <p role="status" className="rounded-md bg-background p-3 text-sm">
          <span className="font-medium">{summary.discipline} · {summary.percent}% de acertos.</span>{" "}
          {summary.passed ? "Meta atingida. Bloco concluído." : "Bloco concluído. A próxima sessão desta matéria começa pelo reestudo dos erros."}
        </p>}
        {subject ? <div className="space-y-1">
          <p className="font-medium">Próximo bloco · {subject.name}</p>
          {block?.thematicFocus && <p className="text-sm text-muted-foreground">{block.thematicFocus}</p>}
          {block?.studyHint && <p className="text-sm text-muted-foreground">{block.studyHint}</p>}
          {subject.bookmarkPdfName && <p className="text-sm text-muted-foreground">{subject.bookmarkPdfName}</p>}
          {subject.bookmarkNote && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{subject.bookmarkNote}</p>}
        </div> : <p className="text-sm text-muted-foreground">O TQR precisa de um bloco atual com matéria de Concursos.</p>}
        <div className="flex flex-wrap gap-2">
          <Button disabled={!cycle || !block || !subject || Boolean(active) || action.isPending} onClick={() => {
            if (!cycle || !block) return;
            setSummary(null);
            action.mutate({ path: "/tqr/start", body: { cycleId: cycle.id, blockId: block.id, revision: cycle.updatedAt } });
          }}>Iniciar TQR</Button>
          <Button asChild variant="outline"><Link to="/cycles">Ver ciclo</Link></Button>
        </div>
      </>}
    </section>
  );
}

export function WebQuestionHistory({ entries }: { entries: WebQuestionEntry[] }) {
  return (
    <section aria-labelledby="web-question-history-heading" className="space-y-3">
      <h2 id="web-question-history-heading" className="text-xl font-semibold">Histórico de questões</h2>
      {entries.length === 0 ? <p className="text-sm text-muted-foreground">As questões e os simulados registrados aparecem aqui.</p>
        : <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {entries.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 p-4">
              <div className="min-w-0 break-words">
                <p className="font-medium">{entry.disciplineName ?? "Sem matéria"} · {entry.isSimulado ? "Simulado" : entry.isTqr ? "TQR" : "Questões"}</p>
                {entry.topicName && <p className="text-sm text-muted-foreground">{entry.topicName}{entry.segment ? " · Segmento " + SEGMENT_LABELS[entry.segment - 1] : ""}</p>}
                <time className="text-sm text-muted-foreground" dateTime={entry.createdAt}>{dateFormat.format(new Date(entry.createdAt))}</time>
              </div>
              <span className="text-sm tabular-nums">{entry.correctCount}/{entry.resolvedCount} acertos</span>
            </li>
          ))}
        </ul>}
    </section>
  );
}

