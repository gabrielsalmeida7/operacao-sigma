import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { formatDateBR } from "@/lib/dates";
import { BLOCK_TYPE_LABELS } from "@/lib/study-cycles/constants";
import { ESTRATEGIA_ATRF_COURSES } from "@/lib/study-cycles/estrategiaCatalog";
import type { CycleBlockType } from "@/lib/db/types";
import { contestCourseCode, requestWebStudy, WEB_STUDY_QUERY, type WebCycleBlock, type WebStudyState } from "@/lib/web-study";

const panel = "space-y-4 rounded-lg border border-border bg-card p-4 sm:p-5";
const selectClass = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function useContestAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ path, body }: { path: string; body: object }) => requestWebStudy(path, body),
    onSuccess: () => client.invalidateQueries({ queryKey: WEB_STUDY_QUERY }),
  });
}

export function WebEditals() {
  const { contests: { editals, subjects } } = useOutletContext<WebStudyState>();
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const action = useContestAction();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    action.mutate({ path: "/editals", body: {
      name: fields.get("name"), organ: fields.get("organ"), examDate: fields.get("examDate"), notes: fields.get("notes"), subjectIds: selected,
    } }, { onSuccess: () => { setEditing(false); setSelected([]); } });
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight">Editais</h1>
        {!editing && <Button onClick={() => setEditing(true)}>Novo edital</Button>}
      </header>
      {editing && (
        <form className={panel} onSubmit={save}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="edital-name">Nome do edital</Label><Input id="edital-name" name="name" required maxLength={150} /></div>
            <div className="space-y-1.5"><Label htmlFor="edital-organ">Órgão</Label><Input id="edital-organ" name="organ" maxLength={150} /></div>
            <div className="space-y-1.5"><Label htmlFor="edital-date">Data da prova</Label><Input id="edital-date" name="examDate" type="date" required /></div>
            <div className="space-y-1.5"><Label htmlFor="edital-notes">Observações</Label><Input id="edital-notes" name="notes" maxLength={2000} /></div>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Matérias do edital</legend>
            <p className="text-sm text-muted-foreground">A ordem em que você marcar as matérias será usada no ciclo.</p>
            <div className="grid gap-x-5 gap-y-2 sm:grid-cols-2">
              {subjects.map((subject) => (
                <label key={subject.id} className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-0.5 accent-primary" checked={selected.includes(subject.id)} onChange={(event) => {
                    setSelected((current) => event.target.checked ? [...current, subject.id] : current.filter((id) => id !== subject.id));
                  }} />
                  {subject.name}
                </label>
              ))}
            </div>
          </fieldset>
          {action.error && <p role="alert" className="text-sm text-destructive">{action.error.message}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={!selected.length || action.isPending}>{action.isPending ? "Salvando…" : "Salvar edital"}</Button>
            <Button type="button" variant="outline" onClick={() => { setEditing(false); setSelected([]); action.reset(); }}>Cancelar</Button>
          </div>
        </form>
      )}
      {editals.length === 0 && !editing && <p className="text-muted-foreground">Cadastre um edital para montar seu primeiro ciclo.</p>}
      <div className="grid gap-3">
        {editals.map((edital) => (
          <details key={edital.id} className="rounded-lg border border-border bg-card">
            <summary className="cursor-pointer px-4 py-3 font-medium">{edital.name} <span className="ml-1 text-sm font-normal text-muted-foreground">· {formatDateBR(edital.examDate)}</span></summary>
            <div className="space-y-3 border-t border-border px-4 py-3">
              {edital.organ && <p className="text-sm text-muted-foreground">{edital.organ}</p>}
              {edital.notes && <p className="whitespace-pre-wrap text-sm">{edital.notes}</p>}
              {edital.subjectIds.length > 0 ? (
                <ul className="list-disc space-y-1 pl-5 text-sm">{edital.subjectIds.map((id) => (
                  <li key={id}>{subjects.find((subject) => subject.id === id)?.name}</li>
                ))}</ul>
              ) : <p className="text-sm text-muted-foreground">Este edital está sem matérias vinculadas.</p>}
              <Button asChild variant="outline" size="sm"><Link to={"/cycles?edital=" + edital.id}>Ver ciclo</Link></Button>
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}

function blockTitle(block: WebCycleBlock) {
  return block.disciplineName ?? (BLOCK_TYPE_LABELS[block.blockType as CycleBlockType] || "Bloco de estudo");
}

export function WebCycles() {
  const { contests: { editals, cycle } } = useOutletContext<WebStudyState>();
  const [search] = useSearchParams();
  const eligible = editals.filter((edital) => edital.subjectIds.length > 0);
  const [choice, setChoice] = useState(search.get("edital") ?? "");
  const [minutes, setMinutes] = useState("50");
  const editalId = eligible.some((edital) => String(edital.id) === choice) ? choice : String(eligible[0]?.id ?? "");
  const current = cycle?.blocks.find(({ blockNumber }) => blockNumber === cycle.currentBlockNumber);
  const action = useContestAction();

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight">Ciclos</h1>
        <Button asChild variant="outline"><Link to="/cycle-guide">Guia do Ciclo</Link></Button>
      </header>
      {action.error && <p role="alert" className="text-sm text-destructive">{action.error.message}</p>}
      {cycle ? (
        <>
          <section className={panel} aria-labelledby="cycle-current-heading">
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">{cycle.name} · volta {cycle.currentLap} · {cycle.sessionMinutes} min por bloco</p>
              <h2 className="text-xl font-semibold" id="cycle-current-heading">{current ? "Próximo bloco · " + blockTitle(current) : "Ciclo sem bloco atual"}</h2>
            </div>
            {current?.thematicFocus && <p className="text-sm">{current.thematicFocus}</p>}
            {current?.studyHint && <p className="text-sm text-muted-foreground">{current.studyHint}</p>}
            {current && <div className="flex flex-wrap gap-2">
              {current.disciplineId !== null && <Button asChild><Link to={"/study?area=concurso&disciplina=" + contestCourseCode(current.disciplineId)}>Estudar matéria</Link></Button>}
              <Button variant="outline" disabled={action.isPending} onClick={() => action.mutate({
                path: "/cycles/" + cycle.id + "/complete", body: { block: cycle.currentBlockNumber, lap: cycle.currentLap },
              })}>Concluir bloco</Button>
            </div>}
          </section>
          {cycle.blocks.length > 0 && <ol aria-label="Ordem do ciclo" className="divide-y divide-border rounded-lg border border-border bg-card">
            {cycle.blocks.map((block) => <li key={block.blockNumber} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <span><span className="mr-2 tabular-nums text-muted-foreground">{block.blockNumber}.</span>{blockTitle(block)}</span>
              {block.blockNumber === cycle.currentBlockNumber && <Badge>Próximo</Badge>}
            </li>)}
          </ol>}
        </>
      ) : eligible.length > 0 ? (
        <form className={panel} onSubmit={(event) => {
          event.preventDefault();
          action.mutate({ path: "/cycles", body: { editalId: Number(editalId), sessionMinutes: Number(minutes) } });
        }}>
          <h2 className="text-lg font-semibold">Montar ciclo</h2>
          <p className="text-sm text-muted-foreground">O ciclo segue a ordem das matérias marcadas no edital. Ao terminar a fila, o Sigma volta ao primeiro bloco.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="cycle-edital">Edital</Label>
              <select className={selectClass} id="cycle-edital" value={editalId} onChange={(e) => setChoice(e.target.value)}>
                {eligible.map((edital) => <option key={edital.id} value={edital.id}>{edital.name}</option>)}
              </select>
            </div>
            <div className="space-y-1.5"><Label htmlFor="cycle-minutes">Minutos por bloco</Label>
              <Input id="cycle-minutes" type="number" min={5} max={180} required value={minutes} onChange={(e) => setMinutes(e.target.value)} />
            </div>
          </div>
          <Button type="submit" disabled={action.isPending}>Criar ciclo</Button>
        </form>
      ) : (
        <div className={panel}><p className="text-sm text-muted-foreground">Você precisa de um edital com matérias para criar um ciclo.</p><Button asChild><Link to="/editals">Abrir Editais</Link></Button></div>
      )}
    </div>
  );
}

const guide = [
  ["Abra o edital", "Confira a data da prova e as matérias que entram na sua preparação."],
  ["Siga a fila do ciclo", "Abra o próximo bloco e use Estudar matéria para iniciar o cronômetro com a disciplina selecionada."],
  ["Registre o que você fez", "Finalize o cronômetro para gravar a sessão no Histórico. Volte a Ciclos e conclua o bloco quando terminar a atividade planejada."],
];

export function WebCycleGuide() {
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight">Guia do Ciclo</h1>
        <Button asChild><Link to="/cycles">Abrir Ciclos</Link></Button>
      </header>
      <ol className="divide-y divide-border rounded-lg border border-border bg-card">
        {guide.map(([title, description]) => <li key={title} className="space-y-1 p-4">
          <h2 className="font-semibold">{title}</h2><p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
        </li>)}
      </ol>
      <details className="rounded-lg border border-border bg-card">
        <summary className="cursor-pointer p-4 font-medium">Catálogo do Estratégia · Pré-edital ATRF</summary>
        <ul className="divide-y divide-border border-t border-border">
          {ESTRATEGIA_ATRF_COURSES.map((entry) => <li key={entry.id} className="space-y-1 px-4 py-3 text-sm">
            <p className="font-medium">{entry.name}{entry.professor && " · " + entry.professor}</p>
            {entry.note && <p className="text-muted-foreground">{entry.note}</p>}
          </li>)}
        </ul>
      </details>
    </div>
  );
}
