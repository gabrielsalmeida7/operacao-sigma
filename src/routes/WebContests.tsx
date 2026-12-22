import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { formatDateBR } from "@/lib/dates";
import { ContestArchive, CycleBlockControls, CycleRecords } from "./WebContestManagement";
import { BLOCK_TYPE_LABELS, CYCLE_STATE_LABELS } from "@/lib/study-cycles/constants";
import { ESTRATEGIA_ATRF_COURSES } from "@/lib/study-cycles/estrategiaCatalog";
import type { CycleBlockType } from "@/lib/db/types";
import { contestCourseCode, requestWebStudy, WEB_STUDY_QUERY, type WebContestCycle, type WebContestEdital, type WebContestSubject, type WebCycleBlock, type WebStudyState } from "@/lib/web-study";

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
  const [activeEdital, setActiveEdital] = useState<WebContestEdital | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const action = useContestAction();

  function openForm(edital: WebContestEdital | null) {
    action.reset();
    setActiveEdital(edital);
    setSelected(edital?.subjectIds ?? []);
    setEditing(true);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    action.mutate({ path: "/editals", body: {
      id: activeEdital?.id, name: fields.get("name"), organ: fields.get("organ"), examDate: fields.get("examDate"), notes: fields.get("notes"), subjectIds: selected,
    } }, { onSuccess: () => { setEditing(false); setSelected([]); } });
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight">Editais</h1>
        {!editing && <Button onClick={() => openForm(null)}>Novo edital</Button>}
      </header>
      {editing && (
        <form key={activeEdital?.id ?? "new"} className={panel} onSubmit={save}>
          <h2 className="text-lg font-semibold">{activeEdital ? "Editar edital" : "Novo edital"}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="edital-name">Nome do edital</Label><Input id="edital-name" name="name" autoFocus defaultValue={activeEdital?.name ?? ""} required maxLength={150} /></div>
            <div className="space-y-1.5"><Label htmlFor="edital-organ">Órgão</Label><Input id="edital-organ" name="organ" defaultValue={activeEdital?.organ ?? ""} maxLength={150} /></div>
            <div className="space-y-1.5"><Label htmlFor="edital-date">Data da prova</Label><Input id="edital-date" name="examDate" type="date" defaultValue={activeEdital?.examDate.slice(0, 10) ?? ""} required /></div>
            <div className="space-y-1.5"><Label htmlFor="edital-notes">Observações</Label><Input id="edital-notes" name="notes" defaultValue={activeEdital?.notes ?? ""} maxLength={2000} /></div>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Matérias do edital</legend>
            <p className="text-sm text-muted-foreground">A ordem em que você marcar as matérias será usada ao criar o ciclo. Ajuste a fila ativa em Ciclos.</p>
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
            <Button type="button" variant="outline" disabled={action.isPending} onClick={() => { setEditing(false); setSelected([]); action.reset(); }}>Cancelar</Button>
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
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" disabled={editing} onClick={() => openForm(edital)}>Editar edital</Button>
                <Button asChild variant="outline" size="sm"><Link to={"/cycles?edital=" + edital.id}>Ver ciclo</Link></Button>
              </div>
            </div>
          </details>
        ))}
      </div>
      <ContestArchive />
    </div>
  );
}

function blockTitle(block: WebCycleBlock) {
  return block.disciplineName ?? (BLOCK_TYPE_LABELS[block.blockType as CycleBlockType] || "Bloco de estudo");
}

function CycleOrderEditor({ cycle, onClose }: { cycle: WebContestCycle; onClose: () => void }) {
  const [order, setOrder] = useState(() => cycle.blocks.map(({ id }) => id));
  const [revision] = useState(cycle.updatedAt);
  const [minutes, setMinutes] = useState(String(cycle.sessionMinutes));
  const blocks = new Map(cycle.blocks.map((block) => [block.id, block]));
  const locked = new Set(cycle.lockedBlockIds);
  const action = useContestAction();
  const client = useQueryClient();
  const stale = revision !== cycle.updatedAt;

  function canMove(index: number, destination: number) {
    return !action.isPending && !stale && destination >= 0 && destination < order.length
      && !locked.has(order[index]!) && !locked.has(order[destination]!);
  }

  function move(index: number, destination: number) {
    if (!canMove(index, destination)) return;
    const reordered = [...order];
    [reordered[index], reordered[destination]] = [reordered[destination]!, reordered[index]!];
    setOrder(reordered);
  }

  return (
    <form className={panel} onSubmit={(event) => {
      event.preventDefault();
      action.mutate({ path: "/cycles/" + cycle.id + "/order", body: {
        revision, blockIds: order, sessionMinutes: Number(minutes),
      } }, { onSuccess: onClose, onError: () => void client.invalidateQueries({ queryKey: WEB_STUDY_QUERY }) });
    }}>
      <h2 className="text-lg font-semibold">Ajustar fila</h2>
      <p className="text-sm text-muted-foreground">Reordene os blocos pendentes. Os blocos concluídos nesta volta e o bloco com cronômetro em andamento ficam fixos.</p>
      <div className="max-w-44 space-y-1.5">
        <Label htmlFor="cycle-adjust-minutes">Minutos por bloco</Label>
        <Input id="cycle-adjust-minutes" type="number" min={5} max={180} required value={minutes} onChange={(event) => setMinutes(event.target.value)} />
      </div>
      <ol aria-label="Nova ordem do ciclo" className="divide-y divide-border rounded-lg border border-border">
        {order.map((id, index) => {
          const block = blocks.get(id);
          if (!block) return null;
          const title = blockTitle(block);
          return <li key={id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
            <span className="min-w-0 break-words"><span className="mr-2 tabular-nums text-muted-foreground">{index + 1}.</span>{title}</span>
            {locked.has(id) ? <Badge variant="outline">Fixo</Badge> : <div className="flex gap-1.5">
              <Button type="button" size="sm" variant="outline" aria-label={"Subir " + title} disabled={!canMove(index, index - 1)} onClick={() => move(index, index - 1)}>Subir</Button>
              <Button type="button" size="sm" variant="outline" aria-label={"Descer " + title} disabled={!canMove(index, index + 1)} onClick={() => move(index, index + 1)}>Descer</Button>
            </div>}
          </li>;
        })}
      </ol>
      {(stale || action.error) && <p role="alert" className="text-sm text-destructive">{stale ? "O ciclo mudou. Feche e abra a edição para carregar a fila atual." : action.error?.message}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={action.isPending || stale}>{action.isPending ? "Salvando…" : "Salvar ajustes"}</Button>
        <Button type="button" variant="outline" disabled={action.isPending} onClick={onClose}>Cancelar</Button>
      </div>
    </form>
  );
}

function WeightedCycle({ cycle, subjects, edital, busy }: {
  cycle: WebContestCycle; subjects: WebContestSubject[]; edital?: WebContestEdital; busy: boolean;
}) {
  const action = useContestAction();
  const [notice, setNotice] = useState("");
  const eligible = subjects.filter(({ id }) => !edital || edital.subjectIds.includes(id));
  const available = eligible.filter((item) => item.isInCycle && item.cycleState !== "LOCKED");
  return <details className={panel}>
    <summary className="cursor-pointer font-semibold">Distribuição por pesos{cycle.webWeighted ? " · Ativa" : ""}</summary>
    {cycle.webRebuildPending ? <p className="text-sm text-primary">Nova distribuição programada para a próxima volta.</p>
      : <p className="text-sm text-muted-foreground">O peso define a frequência das matérias ativas. Matérias em manutenção recebem um bloco. Se a volta estiver em andamento, a mudança entra na próxima.</p>}
    {available.length === 0 ? <p className="text-sm text-muted-foreground">Inclua no edital uma matéria ativa ou em manutenção.</p>
      : <form className="space-y-4" key={cycle.updatedAt} onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const weights = Object.fromEntries(available.filter((item) => item.cycleState === "ACTIVE")
          .map(({ id }) => [id, Number(values.get("weight-" + id))]));
        setNotice("");
        action.mutate({
          path: "/cycles/" + cycle.id + "/weighted",
          body: { revision: cycle.updatedAt, weeklySessions: Number(values.get("sessions")), weights },
        }, { onSuccess: () => setNotice("Distribuição salva.") });
      }}>
        <div className="max-w-44 space-y-1.5">
          <Label htmlFor="weighted-sessions">Blocos por volta</Label>
          <Input id="weighted-sessions" name="sessions" type="number" min={available.length} max={100} required
            defaultValue={Math.max(cycle.weeklySessions, available.length)} />
        </div>
        <ul className="divide-y divide-border">
          {eligible.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div className="min-w-0 break-words text-sm">
              <span className="font-medium">{item.name}</span>
              <p className="text-muted-foreground">{CYCLE_STATE_LABELS[item.cycleState]}{!item.isInCycle && item.cycleState !== "LOCKED" ? " · Fora da fila" : ""}</p>
            </div>
            {item.cycleState === "ACTIVE" && Boolean(item.isInCycle) && <div className="flex items-center gap-2">
              <Label htmlFor={"weight-" + item.id} aria-label={"Peso de " + item.name}>Peso</Label>
              <Input id={"weight-" + item.id} name={"weight-" + item.id} type="number" min={1} max={100} required className="w-20"
                defaultValue={Math.max(1, item.weightPercent)} />
            </div>}
          </li>)}
        </ul>
        {action.error && <p role="alert" className="text-sm text-destructive">{action.error.message}</p>}
        {notice && <p role="status" className="text-sm text-primary">{notice}</p>}
        <Button type="submit" disabled={busy || action.isPending}>Aplicar distribuição</Button>
      </form>}
  </details>;
}

export function WebCycles() {
  const { contests: { editals, archivedEditals, cycle, subjects }, tqr, active } = useOutletContext<WebStudyState>();
  const [search] = useSearchParams();
  const [adjusting, setAdjusting] = useState(false);
  const eligible = editals.filter((edital) => edital.subjectIds.length > 0);
  const [choice, setChoice] = useState(search.get("edital") ?? "");
  const [minutes, setMinutes] = useState("50");
  const editalId = eligible.some((edital) => String(edital.id) === choice) ? choice : String(eligible[0]?.id ?? "");
  const current = cycle?.blocks.find(({ blockNumber }) => blockNumber === cycle.currentBlockNumber);
  const activeEdital = [...editals, ...archivedEditals].find((item) => item.id === cycle?.editalId);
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
              {current.disciplineId !== null && current.blockType === "DISCIPLINE" && <Button asChild variant="outline"><Link to="/study?area=concurso&modo=tqr">{tqr ? "Retomar TQR" : "Iniciar TQR"}</Link></Button>}
              {current.disciplineId !== null && <Button asChild variant="outline"><Link to={"/topics?disciplina=" + current.disciplineId}>Gerenciar tópicos</Link></Button>}
              <Button variant="outline" disabled={action.isPending || adjusting || Boolean(tqr)} onClick={() => action.mutate({
                path: "/cycles/" + cycle.id + "/complete", body: { block: cycle.currentBlockNumber, lap: cycle.currentLap, revision: cycle.updatedAt },
              })}>Concluir bloco</Button>
            </div>}
          </section>
          {adjusting ? <CycleOrderEditor key={cycle.id} cycle={cycle} onClose={() => setAdjusting(false)} /> : cycle.blocks.length > 0 && <>
            <div className="flex flex-wrap justify-end gap-2">
              {Boolean(cycle.canUndo) && <Button variant="outline" disabled={action.isPending || active?.area === "concurso"} onClick={() => {
                if (window.confirm("Reabrir o último bloco concluído? As sessões e as questões registradas serão preservadas.")) {
                  action.mutate({ path: "/cycles/" + cycle.id + "/undo", body: { revision: cycle.updatedAt } });
                }
              }}>Desfazer último bloco</Button>}
              <Button variant="outline" disabled={action.isPending} onClick={() => setAdjusting(true)}>Ajustar fila</Button>
            </div>
            <ol aria-label="Ordem do ciclo" className="divide-y divide-border rounded-lg border border-border bg-card">
              {cycle.blocks.map((block) => <li key={block.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span><span className="mr-2 tabular-nums text-muted-foreground">{block.blockNumber}.</span>{blockTitle(block)}</span>
                {block.blockNumber === cycle.currentBlockNumber ? <Badge>Próximo</Badge> : cycle.completedBlockNumbers.includes(block.blockNumber) && <Badge variant="outline">Concluído</Badge>}
              </li>)}
            </ol>
            <CycleBlockControls key={cycle.id} cycle={cycle} subjects={subjects.filter((item)=>!activeEdital||activeEdital.subjectIds.includes(item.id))}
              busy={action.isPending || active?.area === "concurso"} />
            <WeightedCycle key={cycle.id} cycle={cycle} subjects={subjects} edital={activeEdital} busy={action.isPending} />
          </>}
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
      <CycleRecords subjects={subjects} />
    </div>
  );
}

const guide = [
  ["Abra o edital", "Confira a data da prova e as matérias que entram na sua preparação."],
  ["Siga a fila do ciclo", "Abra o próximo bloco e escolha Iniciar TQR para seguir as fases, ou Estudar matéria para usar o cronômetro livre."],
  ["Registre o que você fez", "No TQR, salve o resultado das questões para concluir o bloco. Com o cronômetro livre, finalize a sessão e conclua o bloco em Ciclos."],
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
