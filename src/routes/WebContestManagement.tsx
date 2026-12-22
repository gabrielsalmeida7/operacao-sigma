import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useOutletContext } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BLOCK_TYPE_LABELS, CYCLE_STATE_LABELS } from "@/lib/study-cycles/constants";
import { requestWebStudy, WEB_STUDY_QUERY, type WebContestCycle, type WebContestSubject, type WebCycleBlock, type WebStudyState } from "@/lib/web-study";

const panel = "space-y-4 rounded-lg border border-border bg-card p-4 sm:p-5";
const select = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";
const date = new Intl.DateTimeFormat("pt-BR", {dateStyle:"short",timeStyle:"short",timeZone:"America/Sao_Paulo"});
const activityLabels = {review:"Revisão",essay:"Discursiva",mock:"Simulado"};
type CycleHistory = {
  versions: {cycleId:number; name:string; lap:number; blockNumber:number; title:string; completedAt:string}[];
  mixed: {id:number; kind:keyof typeof activityLabels; minutes:number; note:string|null; subjectName:string|null; createdAt:string; resolved:number; correct:number}[];
};

function useAction() {
  const client=useQueryClient();
  return useMutation({
    mutationFn:({path,body}:{path:string;body:object})=>requestWebStudy(path,body),
    onSuccess:()=>client.invalidateQueries({queryKey:WEB_STUDY_QUERY}),
  });
}

export function WebContestSubjects() {
  const {contests:{subjects}}=useOutletContext<WebStudyState>();
  const [editing,setEditing]=useState<WebContestSubject | "new" | null>(null);
  const [notice,setNotice]=useState("");
  const action=useAction();
  const subject=editing === "new" ? null : editing;
  function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f=new FormData(event.currentTarget);
    action.mutate({path:"/subjects",body:{
      id:subject?.id,name:f.get("name"),blockMinutes:Number(f.get("minutes")),cycleState:f.get("state"),studyPhase:f.get("phase"),
      included:f.has("included"), theoryComplete:f.has("theory"),
    }},{onSuccess:()=>{setEditing(null);setNotice("Matéria salva.");}});
  }
  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-bold tracking-tight">Matérias de Concursos</h1>
      <Button onClick={()=>{action.reset();setNotice("");setEditing("new");}}>Nova matéria</Button>
    </header>
    {notice && <p role="status" className="text-sm text-primary">{notice}</p>}
    {editing && <form className={panel} key={subject?.id ?? "new"} onSubmit={save}>
      <h2 className="text-lg font-semibold">{subject?"Editar matéria":"Nova matéria"}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label htmlFor="subject-name">Nome</Label><Input id="subject-name" name="name" required maxLength={120} defaultValue={subject?.name}/></div>
        <div><Label htmlFor="subject-minutes">Minutos por bloco</Label><Input id="subject-minutes" name="minutes" type="number" min={5} max={180} required defaultValue={subject?.blockMinutes ?? 50}/></div>
        <div><Label htmlFor="subject-state">Estado no ciclo</Label><select id="subject-state" name="state" className={select} defaultValue={subject?.cycleState ?? "ACTIVE"}>
          {Object.entries(CYCLE_STATE_LABELS).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select></div>
        <div><Label htmlFor="subject-phase">Fase de estudo</Label><select id="subject-phase" name="phase" className={select} defaultValue={subject?.studyPhase ?? "PDF"}>
          <option value="PDF">Teoria</option><option value="QUESTIONS">Questões</option>
        </select></div>
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex gap-2"><input type="checkbox" name="included" defaultChecked={Boolean(subject?.isInCycle ?? 1)}/> Participa da fila ponderada</label>
        <label className="flex gap-2"><input type="checkbox" name="theory" defaultChecked={Boolean(subject?.theoryComplete)}/> Teoria concluída</label>
      </div>
      {action.error && <p role="alert" className="text-sm text-destructive">{action.error.message}</p>}
      <div className="flex flex-wrap gap-2"><Button type="submit" disabled={action.isPending}>Salvar matéria</Button>
        <Button type="button" variant="outline" disabled={action.isPending} onClick={()=>setEditing(null)}>Cancelar</Button></div>
    </form>}
    <ul className="divide-y divide-border rounded-lg border border-border bg-card">
      {subjects.map((item)=><li key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <div className="min-w-0 break-words"><p className="font-medium">{item.name}</p>
          <p className="text-sm text-muted-foreground">{CYCLE_STATE_LABELS[item.cycleState]} · {item.studyPhase==="PDF"?"Teoria":"Questões"} · {item.isInCycle?"Na distribuição":"Fora da distribuição"}</p>
        </div>
        <div className="flex gap-2"><Button variant="outline" size="sm" onClick={()=>{action.reset();setNotice("");setEditing(item);}}>Editar</Button>
          <Button asChild variant="outline" size="sm"><Link to={"/topics?disciplina="+item.id}>Tópicos</Link></Button></div>
      </li>)}
    </ul>
  </div>;
}

export function CycleBlockControls({cycle,subjects,busy}:{cycle:WebContestCycle;subjects:WebContestSubject[];busy:boolean}) {
  const pending=cycle.blocks.filter((item)=>!cycle.completedBlockNumbers.includes(item.blockNumber));
  const [selected,setSelected]=useState("");
  const block=pending.find((item)=>String(item.id)===selected) ?? pending[0];
  const action=useAction();
  const send=(item:WebCycleBlock,body:object)=>action.mutate({path:"/cycles/"+cycle.id+"/block",body:{revision:cycle.updatedAt,blockId:item.id,...body}});
  if (!block) return null;
  return <section className={panel}>
    <h2 className="font-semibold">Selecionar ou editar um bloco</h2>
    <div className="space-y-2">
      <Label htmlFor="cycle-pending-block">Bloco pendente</Label>
      <select id="cycle-pending-block" className={select} value={block.id} onChange={(event)=>setSelected(event.target.value)}>
        {pending.map((item)=><option key={item.id} value={item.id}>{item.blockNumber} · {item.disciplineName ?? BLOCK_TYPE_LABELS[item.blockType as keyof typeof BLOCK_TYPE_LABELS]}</option>)}
      </select>
      <Button variant="outline" disabled={busy||action.isPending||block.blockNumber===cycle.currentBlockNumber} onClick={()=>send(block,{action:"select"})}>Ir para este bloco</Button>
    </div>
    <form key={block.id + ":" + cycle.updatedAt} className="space-y-3" onSubmit={(event)=>{
      event.preventDefault();
      const f=new FormData(event.currentTarget);
      const subject=String(f.get("subject") ?? "");
      send(block,{action:"edit",blockType:f.get("type"),disciplineId:subject?Number(subject):null,thematicFocus:f.get("focus"),studyHint:f.get("hint")});
    }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label htmlFor="cycle-edit-type">Tipo de bloco</Label><select id="cycle-edit-type" className={select} name="type" defaultValue={block.blockType}>
          {Object.entries(BLOCK_TYPE_LABELS).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select></div>
        <div><Label htmlFor="cycle-edit-subject">Matéria</Label><select id="cycle-edit-subject" className={select} name="subject" defaultValue={block.disciplineId ?? ""}>
          <option value="">Sem matéria</option>{subjects.map((item)=><option key={item.id} value={item.id}>{item.name}</option>)}
        </select></div>
        <div><Label htmlFor="cycle-edit-focus">Foco</Label><Input id="cycle-edit-focus" name="focus" maxLength={500} defaultValue={block.thematicFocus ?? ""}/></div>
        <div><Label htmlFor="cycle-edit-hint">Orientação de estudo</Label><Input id="cycle-edit-hint" name="hint" maxLength={500} defaultValue={block.studyHint ?? ""}/></div>
      </div>
      {action.error && <p role="alert" className="text-sm text-destructive">{action.error.message}</p>}
      {action.isSuccess && <p role="status" className="text-sm text-primary">Bloco atualizado.</p>}
      <Button type="submit" disabled={busy||action.isPending}>Salvar bloco</Button>
    </form>
  </section>;
}

export function CycleRecords({subjects}:{subjects:WebContestSubject[]}) {
  const [kind,setKind]=useState<keyof typeof activityLabels>("review");
  const [volta,setVolta]=useState("");
  const history=useQuery({queryKey:[...WEB_STUDY_QUERY,"cycle-history"],queryFn:()=>requestWebStudy<CycleHistory>("/cycles/history")});
  const action=useAction();
  const versions=history.data?.versions ?? [];
  const groups=new Map<string, typeof versions[number]>();
  for (const row of versions) groups.set(row.cycleId+":"+row.lap,row);
  const selected=groups.has(volta) ? volta : groups.keys().next().value;
  const completed=versions.filter((row)=>row.cycleId+":"+row.lap===selected).sort((a,b)=>a.blockNumber-b.blockNumber);
  return <div className="space-y-4">
    <details className={panel}>
      <summary className="cursor-pointer font-semibold">Voltas registradas</summary>
      {history.isPending ? <p role="status">Carregando as voltas…</p>
        : history.isError ? <p role="alert">{history.error.message}</p>
        : groups.size===0 ? <p className="text-sm text-muted-foreground">As conclusões do ciclo aparecem aqui.</p> : <>
          <div><Label htmlFor="cycle-history-lap">Volta</Label><select id="cycle-history-lap" className={select} value={selected} onChange={(event)=>setVolta(event.target.value)}>
            {[...groups].map(([key,row])=><option key={key} value={key}>{row.name} · Volta {row.lap}</option>)}
          </select></div>
          <ul className="divide-y divide-border">{completed.map((row)=><li key={row.blockNumber} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
            <span>{row.blockNumber}. {BLOCK_TYPE_LABELS[row.title as keyof typeof BLOCK_TYPE_LABELS] ?? row.title}</span>
            <time dateTime={row.completedAt} className="text-muted-foreground">{date.format(new Date(row.completedAt))}</time>
          </li>)}</ul>
        </>}
    </details>
    <details className={panel}>
      <summary className="cursor-pointer font-semibold">Ciclo misto</summary>
      <form className="space-y-3" onSubmit={(event)=>{
        event.preventDefault();
        const form=event.currentTarget;
        const f=new FormData(form);
        action.mutate({path:"/cycles/mixed",body:{kind,disciplineId:f.get("subject") ? Number(f.get("subject")):null,
          minutes:Number(f.get("minutes")),note:f.get("note"),resolved:Number(f.get("resolved")),correct:Number(f.get("correct"))}},{onSuccess:()=>form.reset()});
      }}>
        <p className="text-sm text-muted-foreground">Registre revisão, discursiva ou simulado fora da fila rotativa.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label htmlFor="mixed-kind">Atividade</Label><select id="mixed-kind" value={kind} className={select} onChange={(event)=>setKind(event.target.value as keyof typeof activityLabels)}>
            {Object.entries(activityLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}
          </select></div>
          <div><Label htmlFor="mixed-subject">Matéria (opcional)</Label><select id="mixed-subject" name="subject" className={select}>
            <option value="">Sem matéria</option>{subjects.map(({id,name})=><option key={id} value={id}>{name}</option>)}
          </select></div>
          <div><Label htmlFor="mixed-minutes">Minutos estudados</Label><Input id="mixed-minutes" name="minutes" type="number" min={0} max={600} defaultValue={0}/></div>
          <div><Label htmlFor="mixed-note">Anotação</Label><Input id="mixed-note" name="note" maxLength={1000}/></div>
          {kind==="mock" && <>
            <div><Label htmlFor="mixed-resolved">Questões resolvidas</Label><Input id="mixed-resolved" name="resolved" type="number" min={0} max={10000}/></div>
            <div><Label htmlFor="mixed-correct">Acertos</Label><Input id="mixed-correct" name="correct" type="number" min={0} max={10000}/></div>
          </>}
        </div>
        {action.error && <p role="alert" className="text-sm text-destructive">{action.error.message}</p>}
        {action.isSuccess && <p role="status" className="text-sm text-primary">Atividade registrada.</p>}
        <Button type="submit" disabled={action.isPending}>Registrar atividade</Button>
      </form>
      {Boolean(history.data?.mixed.length) && <ul className="divide-y divide-border">{history.data?.mixed.map((row)=><li className="space-y-1 py-2 text-sm" key={row.id}>
        <p>{activityLabels[row.kind]}{row.subjectName?" · "+row.subjectName:""} · {row.minutes} min{row.resolved ? " · "+row.correct+"/"+row.resolved+" acertos":""}</p>
        {row.note && <p className="break-words text-muted-foreground">{row.note}</p>}
      </li>)}</ul>}
    </details>
  </div>;
}

export function ContestArchive() {
  const {contests:{editals,archivedEditals}}=useOutletContext<WebStudyState>();
  const action=useAction();
  return <details className={panel}>
    <summary className="cursor-pointer font-semibold">Arquivar ou restaurar editais</summary>
    {action.error && <p role="alert" className="text-sm text-destructive">{action.error.message}</p>}
    {action.isSuccess && <p role="status" className="text-sm text-primary">Lista de editais atualizada.</p>}
    {[...editals,...archivedEditals].length ? <ul className="divide-y divide-border">
      {[...editals,...archivedEditals].map((item)=>{
        const archived=archivedEditals.some((edital)=>edital.id===item.id);
        return <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <span className="break-words text-sm">{item.name}{archived?" · Arquivado":""}</span>
          <Button size="sm" variant="outline" disabled={action.isPending} onClick={()=>action.mutate({path:"/editals/"+item.id+"/visibility",body:{active:archived}})}>
            {archived?"Restaurar edital":"Arquivar edital"}
          </Button>
        </li>;
      })}
    </ul>:<p className="text-sm text-muted-foreground">Nenhum edital cadastrado.</p>}
  </details>;
}
