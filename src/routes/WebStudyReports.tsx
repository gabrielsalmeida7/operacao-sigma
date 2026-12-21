import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { contestCourseCode, requestWebStudy, WEB_STUDY_QUERY, type WebStudyArea, type WebStudyState, type WebStudyTotals, type WebStudyWeek } from "@/lib/web-study";

const panel = "space-y-4 rounded-lg border border-border bg-card p-4 sm:p-5";
const number = new Intl.NumberFormat("pt-BR");
const dayLabel = new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "UTC" });

function dateValue(day: string) {
  return new Date(day + "T00:00:00Z");
}

function duration(seconds: number) {
  if (seconds > 0 && seconds < 60) return "< 1 min";
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours ? hours + " h " + minutes % 60 + " min" : minutes + " min";
}

function accuracy(stats: WebStudyTotals) {
  return stats.questions ? number.format(Math.round(stats.correct * 100 / stats.questions)) + "%" : "—";
}

function range(start: string, end: string) {
  return shortDate.format(dateValue(start)) + " a " + shortDate.format(dateValue(end));
}

function useStudyReport(area: WebStudyArea, date?: string) {
  return useQuery({
    queryKey: [...WEB_STUDY_QUERY, "report", area, date ?? null],
    queryFn: () => requestWebStudy<WebStudyWeek>("/reports/" + area + (date ? "?date=" + encodeURIComponent(date) : "")),
  });
}

function ReportResult({ query, children }: { query: ReturnType<typeof useStudyReport>; children: (report: WebStudyWeek) => ReactNode }) {
  if (query.isPending) return <p role="status" className="text-muted-foreground">Carregando dados de estudo…</p>;
  if (query.isError) return <div role="alert" className={panel}>
    <p>{query.error.message}</p>
    <Button variant="outline" onClick={() => void query.refetch()}>Tentar novamente</Button>
  </div>;
  return children(query.data);
}

function showQuestions(area: WebStudyArea, report: WebStudyWeek) {
  return area === "concurso" || report.current.questions + report.previous.questions + report.current.mocks + report.previous.mocks > 0;
}

function PeriodTotals({ title, stats, questions }: { title: string; stats: WebStudyTotals; questions: boolean }) {
  const values = [
    { label: "Tempo de estudo", value: duration(stats.seconds) },
    { label: "Sessões concluídas", value: number.format(stats.sessions) },
    ...(questions ? [
      { label: "Questões resolvidas", value: number.format(stats.questions) },
      { label: "Taxa de acertos", value: accuracy(stats) },
    ] : []),
  ];
  return <section className={panel}>
    <h2 className="text-lg font-semibold">{title}</h2>
    <dl className="divide-y divide-border">
      {values.map(({ label, value }) => <div key={label} className="flex items-baseline justify-between gap-3 py-2">
        <dt className="text-sm text-muted-foreground">{label}</dt><dd className="text-right font-medium tabular-nums">{value}</dd>
      </div>)}
    </dl>
  </section>;
}

export function WebStudyDashboard({ area }: { area: WebStudyArea }) {
  const { active, contests, courses } = useOutletContext<WebStudyState>();
  const query = useStudyReport(area);
  const contest = area === "concurso";
  const suffix = contest ? "?area=concurso" : "";
  const current = contests.cycle?.blocks.find((block) => block.blockNumber === contests.cycle?.currentBlockNumber);
  const nextCourse = courses.find((course) => course.status === "active") ?? courses.find((course) => course.status === "available");
  const studyLink = contest
    ? "/study?area=concurso" + (current?.disciplineId ? "&disciplina=" + contestCourseCode(current.disciplineId) : "")
    : "/study" + (nextCourse ? "?disciplina=" + nextCourse.code : "");
  const sessionLink = active ? "/study?" + new URLSearchParams({ area: active.area, modo: active.mode }).toString() : studyLink;
  const hasActive = active?.area === area;
  const suggestion = contest ? current?.disciplineName : nextCourse?.name;
  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-bold tracking-tight">Painel de estudos</h1>
      <Button asChild variant="outline"><Link to={"/weekly" + suffix}>Relatório semanal</Link></Button>
    </header>
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-card p-4 sm:p-5">
      <div className="min-w-0 space-y-1">
        <h2 className="text-lg font-semibold">{hasActive ? "Sessão em andamento" : contest ? "Próximo bloco" : "Próxima disciplina"}</h2>
        <p className="break-words text-sm text-muted-foreground">
          {hasActive ? active.disciplineName : suggestion ?? (contest ? "Configure um ciclo para organizar sua fila." : "Consulte a grade de Programação.")}
        </p>
      </div>
      <Button asChild><Link to={hasActive ? sessionLink : suggestion ? studyLink : contest ? "/cycles" : "/knowledge"}>
        {hasActive ? "Retomar estudo" : suggestion ? "Estudar" : contest ? "Ver ciclos" : "Ver grade"}
      </Link></Button>
    </section>
    <ReportResult query={query}>{(report) => {
      const today = report.days.find((day) => day.date === report.today)!;
      const questions = showQuestions(area, report);
      return <>
        <div className="grid gap-4 sm:grid-cols-2">
          <PeriodTotals title="Hoje" stats={today} questions={questions} />
          <PeriodTotals title={"Esta semana · " + range(report.start, report.end)} stats={report.current} questions={questions} />
        </div>
        {report.current.sessions + report.current.questions + report.current.mocks === 0 &&
          <p className="text-sm text-muted-foreground">O resumo desta semana é preenchido quando você finaliza uma sessão ou registra questões.</p>}
      </>;
    }}</ReportResult>
  </div>;
}

function WeekComparison({ report, questions }: { report: WebStudyWeek; questions: boolean }) {
  const metrics = [
    { label: "Tempo estudado", format: (stats: WebStudyTotals) => duration(stats.seconds) },
    { label: "Sessões", format: (stats: WebStudyTotals) => number.format(stats.sessions) },
    ...(questions ? [
      { label: "Questões", format: (stats: WebStudyTotals) => number.format(stats.questions) },
      { label: "Acertos", format: accuracy },
      { label: "Simulados", format: (stats: WebStudyTotals) => number.format(stats.mocks) },
    ] : []),
  ];
  return <section className={panel}>
    <h2 className="text-lg font-semibold">Comparação semanal</h2>
    <table className="w-full border-collapse text-left text-sm tabular-nums">
      <thead className="border-b border-border text-muted-foreground">
        <tr><th scope="col" className="pb-2 font-medium">Indicador</th>
          <th scope="col" className="px-1 pb-2 text-right font-medium">{range(report.start, report.end)}</th>
          <th scope="col" className="pb-2 text-right font-medium">{range(report.previousStart, report.previousEnd)}</th></tr>
      </thead>
      <tbody>{metrics.map(({ label, format }) => <tr key={label} className="border-b border-border last:border-0">
        <th scope="row" className="py-2 font-normal">{label}</th><td className="px-1 text-right font-medium">{format(report.current)}</td>
        <td className="text-right text-muted-foreground">{format(report.previous)}</td>
      </tr>)}</tbody>
    </table>
    {report.end === report.today && <p className="text-sm text-muted-foreground">A semana em andamento é comparada com os mesmos dias da semana anterior.</p>}
  </section>;
}

function WeekDays({ report, questions }: { report: WebStudyWeek; questions: boolean }) {
  const days = report.days.filter((day) => day.date <= report.end);
  const maxSeconds = Math.max(1, ...days.map((day) => day.seconds));
  return <section className={panel}>
    <h2 className="text-lg font-semibold">Estudo por dia</h2>
    <ul className="space-y-3">{days.map((day) => <li key={day.date} className="grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-center gap-2 text-sm">
      <time dateTime={day.date} className="capitalize">{dayLabel.format(dateValue(day.date))} {shortDate.format(dateValue(day.date))}</time>
      <span aria-hidden="true" className="h-1.5 rounded-full bg-muted">
        <span className="block h-full rounded-full bg-primary" style={{ width: day.seconds * 100 / maxSeconds + "%" }} />
      </span>
      <span className="text-right tabular-nums">{duration(day.seconds)}{questions && day.questions > 0 ? " · " + number.format(day.questions) + " questões" : ""}</span>
    </li>)}</ul>
  </section>;
}

export function WebWeeklyReport({ area }: { area: WebStudyArea }) {
  const [search, setSearch] = useSearchParams();
  const selected = search.get("data") ?? undefined;
  const query = useStudyReport(area, selected);
  function changeDate(value: string) {
    setSearch((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set("data", value);
      else next.delete("data");
      return next;
    }, { replace: true });
  }

  return <div className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <h1 className="text-3xl font-bold tracking-tight">Relatório semanal</h1>
      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1.5">
          <Label htmlFor="week-date">Data da semana</Label>
          <Input id="week-date" name="week-date" type="date" min="1900-01-01" max={query.data?.today}
            value={selected ?? query.data?.today ?? ""} onChange={(event) => changeDate(event.target.value)} />
        </div>
        {selected && <Button variant="outline" onClick={() => changeDate("")}>Semana atual</Button>}
      </div>
    </header>
    <ReportResult query={query}>{(report) => {
      const questions = showQuestions(area, report);
      return <>
        <p className="text-sm text-muted-foreground">{report.start === report.end ? fullDate.format(dateValue(report.start)) : range(report.start, report.end) + "/" + report.end.slice(0, 4)} · horário de Brasília</p>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <WeekComparison report={report} questions={questions} />
          <WeekDays report={report} questions={questions} />
        </div>
        <section className={panel}>
          <div className="space-y-1">
            <h2 className="text-lg font-semibold">Por matéria</h2>
            {questions && <p className="text-sm text-muted-foreground">A taxa de acertos considera exercícios e questões do TQR. Simulados têm contagem própria.</p>}
          </div>
          {report.subjects.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma atividade registrada nesta área para a semana selecionada.</p>
            : <ul className="divide-y divide-border">{report.subjects.map((subject) => <li key={subject.id ?? "uncategorized"} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
              <span className="min-w-0 break-words font-medium">{subject.name}</span>
              <span className="text-muted-foreground tabular-nums">
                {duration(subject.seconds)}
                {questions && " · " + number.format(subject.questions) + " questões · " + (subject.questions ? accuracy(subject) + " de acertos" : "sem acertos registrados")}
                {subject.mocks > 0 && " · " + number.format(subject.mocks) + (subject.mocks === 1 ? " simulado" : " simulados")}
              </span>
            </li>)}</ul>}
        </section>
      </>;
    }}</ReportResult>
  </div>;
}
