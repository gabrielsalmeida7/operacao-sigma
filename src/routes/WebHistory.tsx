import type { FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SEGMENT_LABELS } from "@/lib/study-cycles/constants";
import { formatDuration } from "@/lib/utils";
import { requestWebStudy, WEB_STUDY_QUERY, type WebHistoryEntry, type WebHistoryMonth, type WebStudyArea, type WebStudyHistory } from "@/lib/web-study";

const panel = "space-y-4 rounded-lg border border-border bg-card p-4 sm:p-5";
const selectClass = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
const monthFormat = new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" });
const quantity = new Intl.NumberFormat("pt-BR");
const filterKeys = ["from", "to", "subject", "kind"] as const;
const kindLabels = { session: "Sessão", questions: "Questões", mock: "Simulado" };

function filterTitle(record: WebHistoryEntry) {
  return record.isTqr ? "TQR · " + kindLabels[record.kind].toLocaleLowerCase("pt-BR") : kindLabels[record.kind];
}

function HistoryRow({ record }: { record: WebHistoryEntry }) {
  const score = record.resolvedCount > 0 ? quantity.format(Math.round(100 * record.correctCount / record.resolvedCount)) + "%" : null;
  return <li className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 px-4 py-3 sm:px-5">
    <div className="min-w-0 space-y-1 break-words">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-medium">{record.disciplineName ?? "Sem matéria"}</p>
        <Badge variant="outline">{filterTitle(record)}</Badge>
      </div>
      {record.topicName && <p className="text-sm text-muted-foreground">
        {record.topicName}{record.segment && SEGMENT_LABELS[record.segment - 1] ? " · Segmento " + SEGMENT_LABELS[record.segment - 1] : ""}
      </p>}
      <time className="text-sm text-muted-foreground" dateTime={record.timestamp}>{dateFormat.format(new Date(record.timestamp))}</time>
    </div>
    <p className="text-sm tabular-nums">
      {record.kind === "session" ? formatDuration(record.durationSec)
        : quantity.format(record.correctCount) + "/" + quantity.format(record.resolvedCount) + " acertos" + (score ? " · " + score : "")}
    </p>
  </li>;
}

function durationLabel(seconds: number) {
  if (seconds > 0 && seconds < 60) return "< 1 min";
  const minutes = Math.floor(seconds / 60);
  return minutes >= 60 ? Math.floor(minutes / 60) + " h " + minutes % 60 + " min" : minutes + " min";
}

function MonthlyBars({ months, kind }: { months: WebHistoryMonth[]; kind: "time" | "questions" | "mocks" }) {
  const value = (month: WebHistoryMonth) => kind === "time" ? month.seconds : kind === "mocks" ? month.mocks : month.questions;
  const peak = Math.max(1, ...months.map(value));
  const hasData = months.some((month) => value(month) > 0 || (kind === "time" && month.sessions > 0));
  return <section className={panel}>
    <h3 className="font-semibold">{kind === "time" ? "Tempo de estudo por mês" : kind === "mocks" ? "Simulados por mês" : "Questões por mês"}</h3>
    {!hasData ? <p className="text-sm text-muted-foreground">Sem dados neste período.</p>
      : <ul className="space-y-2">{months.map((month) => {
        const amount = value(month);
        return <li key={month.month} className="space-y-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
            <time dateTime={month.month} className="capitalize">{monthFormat.format(new Date(month.month + "-01T00:00:00Z"))}</time>
            <span className="text-right text-muted-foreground tabular-nums">
              {kind === "time" ? durationLabel(amount) : kind === "mocks" ? quantity.format(amount)
                : quantity.format(amount) + " resolvidas · " + quantity.format(month.correct) + " acertos"}
            </span>
          </div>
          <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: amount * 100 / peak + "%" }} />
          </div>
        </li>;
      })}</ul>}
  </section>;
}

export function WebHistory({ area }: { area: WebStudyArea }) {
  const [search, setSearch] = useSearchParams();
  const filters = new URLSearchParams();
  for (const key of [...filterKeys, "page", "year"]) {
    const value = search.get(key);
    if (value) filters.set(key, value);
  }
  const queryString = filters.toString();
  const history = useQuery({
    queryKey: [...WEB_STUDY_QUERY, "history", area, queryString],
    queryFn: () => requestWebStudy<WebStudyHistory>("/history/" + area + "?" + queryString),
  });
  const contest = area === "concurso";
  const kind = search.get("kind") ?? "";
  const from = search.get("from") ?? "";
  const to = search.get("to") ?? "";
  const subject = search.get("subject") ?? "";

  function replace(name: string, value: string) {
    const next = new URLSearchParams(search);
    next.set(name, value);
    setSearch(next);
  }
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next = new URLSearchParams(contest ? { area: "concurso" } : {});
    for (const key of filterKeys) {
      const value = String(form.get(key) ?? "");
      if (value) next.set(key, value);
    }
    setSearch(next);
  }
  function reset() { setSearch(contest ? { area: "concurso" } : {}); }

  const data = history.data;
  const currentYear = data ? Number(data.today.slice(0, 4)) : 0;
  const lastYear = to ? Number(to.slice(0, 4)) : currentYear;
  const firstYear = data ? (from ? Number(from.slice(0, 4)) : Math.min(lastYear, data.firstYear)) : 0;
  const years = data ? Array.from({ length: Math.max(0, lastYear - firstYear + 1) }, (_, index) => lastYear - index) : [];
  if (data && !years.includes(data.year)) years.push(data.year);

  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Histórico de estudos</h1>
        <p className="mt-1 text-sm text-muted-foreground">{contest ? "Concursos" : "Programação"}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {data && <Button asChild variant="outline"><a href="#history-charts">Ver gráficos</a></Button>}
        <Button asChild variant="outline"><Link to={contest ? "/study?area=concurso" : "/study"}>Ir para Estudo</Link></Button>
      </div>
    </header>

    <form className={panel} aria-label="Filtros do histórico" key={JSON.stringify([area, from, to, subject, kind])} onSubmit={apply}>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="space-y-1.5"><Label htmlFor="history-from">De</Label>
          <Input id="history-from" type="date" name="from" min="1900-01-01" max={data?.today} defaultValue={from} /></div>
        <div className="space-y-1.5"><Label htmlFor="history-to">Até</Label>
          <Input id="history-to" type="date" name="to" min="1900-01-01" max={data?.today} defaultValue={to} /></div>
        <div className="min-w-0 space-y-1.5"><Label htmlFor="history-subject">Matéria</Label>
          <select id="history-subject" name="subject" className={selectClass} defaultValue={subject}>
            <option value="">Todas as matérias</option>
            {subject && !data?.subjects.some((item) => (item.id?.toString() ?? "none") === subject) && <option value={subject}>Matéria selecionada</option>}
            {data?.subjects.map((item) => <option key={item.id ?? "none"} value={item.id ?? "none"}>{item.name ?? "Sem matéria"}</option>)}
          </select></div>
        <div className="space-y-1.5"><Label htmlFor="history-kind">Tipo de registro</Label>
          <select id="history-kind" name="kind" className={selectClass} defaultValue={kind}>
            <option value="">Todos os tipos</option>
            <option value="session">Sessões</option>
            <option value="questions">Questões</option>
            <option value="mock">Simulados</option>
          </select></div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit">Aplicar filtros</Button>
        {(from || to || subject || kind || history.isError) && <Button type="button" variant="outline" onClick={reset}>Limpar filtros</Button>}
      </div>
    </form>

    {history.isPending && <p role="status" className="text-sm text-muted-foreground">Carregando histórico…</p>}
    {history.isError && <div role="alert" className={panel}>
      <p>{history.error.message}</p><Button variant="outline" onClick={() => void history.refetch()}>Tentar novamente</Button>
    </div>}
    {data && <>
      <section aria-labelledby="history-records" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="history-records" className="text-xl font-semibold">Registros</h2>
          <p className="text-sm text-muted-foreground" role="status">{quantity.format(data.total)} {data.total === 1 ? "registro" : "registros"}</p>
        </div>
        {data.records.length ? <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {data.records.map((record) => <HistoryRow key={record.kind + "-" + record.id} record={record} />)}
        </ul> : <p className={panel}>Nenhum registro encontrado para estes filtros.</p>}
        {data.totalPages > 1 && <nav aria-label="Paginação do histórico" className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground tabular-nums">Página {data.page} de {data.totalPages}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={data.page <= 1} onClick={() => replace("page", String(data.page - 1))}>Anterior</Button>
            <Button variant="outline" disabled={data.page >= data.totalPages} onClick={() => replace("page", String(data.page + 1))}>Próxima</Button>
          </div>
        </nav>}
      </section>
      <section aria-labelledby="history-charts" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <h2 id="history-charts" className="text-xl font-semibold">Gráficos mensais</h2>
            <p className="text-sm text-muted-foreground">Horário de Brasília · totais de todos os registros que atendem aos filtros</p>
          </div>
          <div className="space-y-1.5"><Label htmlFor="history-year">Ano dos gráficos</Label>
            <select id="history-year" className={selectClass} value={data.year} onChange={(event) => replace("year", event.target.value)}>
              {years.map((year) => <option key={year} value={year}>{year}</option>)}
            </select></div>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          {(!kind || kind === "session") && <MonthlyBars kind="time" months={data.months} />}
          {kind !== "session" && kind !== "mock" && (contest || kind === "questions" || data.months.some(({ questions }) => questions > 0)) &&
            <MonthlyBars kind="questions" months={data.months} />}
          {(kind === "mock" || (!kind && data.months.some(({ mocks }) => mocks > 0))) && <MonthlyBars kind="mocks" months={data.months} />}
        </div>
      </section>
    </>}
  </div>;
}
