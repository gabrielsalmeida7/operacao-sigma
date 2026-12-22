import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requestWebStudy, WEB_STUDY_QUERY, type WebContestSubject, type WebManagedTopic, type WebStudyState } from "@/lib/web-study";

const panel = "space-y-4 rounded-lg border border-border bg-card p-4 sm:p-5";
const statusLabel = { IN_PROGRESS: "Em estudo", COMPLETED: "Concluído", MANDATORY_REVIEW: "Reestudo" };

export function WebTopics() {
  const { contests: { subjects } } = useOutletContext<WebStudyState>();
  const [params, setParams] = useSearchParams();
  const subject = subjects.find(({ id }) => id === Number(params.get("disciplina"))) ?? subjects[0];
  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-bold tracking-tight">Tópicos</h1>
      <Button asChild variant="outline"><Link to="/cycles">Ver ciclo</Link></Button>
    </header>
    {subject ? <>
      <div className="max-w-md space-y-1.5">
        <Label htmlFor="topic-subject">Matéria</Label>
        <select id="topic-subject" className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          value={subject.id} onChange={(event) => setParams({ disciplina: event.target.value })}>
          {subjects.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </div>
      <TopicManager key={subject.id} subject={subject} />
    </> : <p className="text-sm text-muted-foreground">Ainda não há matérias de Concursos.</p>}
  </div>;
}

function TopicManager({ subject }: { subject: WebContestSubject }) {
  const client = useQueryClient();
  const [editing, setEditing] = useState<WebManagedTopic | "new" | null>(null);
  const [notice, setNotice] = useState("");
  const path = "/subjects/" + subject.id;
  const query = useQuery({ queryKey: [...WEB_STUDY_QUERY, "manage-topics", subject.id],
    queryFn: () => requestWebStudy<WebManagedTopic[]>(path + "/topics") });
  const currentTopics = query.data ?? [];
  const action = useMutation({
    mutationFn: ({ endpoint, payload }: { endpoint: string; payload: object }) => requestWebStudy(path + endpoint, payload),
    onSuccess: () => client.invalidateQueries({ queryKey: WEB_STUDY_QUERY }),
  });
  function save(endpoint: string, payload: object, message: string, close = false) {
    setNotice("");
    action.mutate({ endpoint, payload }, { onSuccess: () => {
      if (close) setEditing(null);
      setNotice(message);
    } });
  }
  function saveBookmark(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    save("/bookmark", {
      lessonCode: fields.get("lessonCode"), pdfName: fields.get("pdfName"), note: fields.get("note"),
      pdfsTotal: Number(fields.get("pdfsTotal")), pdfsCurrent: Number(fields.get("pdfsCurrent")),
    }, "Marcador salvo.");
  }

  const topic = typeof editing === "object" ? editing : null;
  return <>
    {notice && <p role="status" className="text-sm text-primary">{notice}</p>}
    {action.error && <p role="alert" className="text-sm text-destructive">{action.error.message}</p>}
    <details className={panel}>
      <summary className="cursor-pointer font-semibold">Onde parei · {subject.pdfsCurrent}/{subject.pdfsTotal} PDFs</summary>
      <form className="space-y-3" onSubmit={saveBookmark} key={JSON.stringify([subject.bookmarkLessonCode, subject.bookmarkPdfName, subject.bookmarkNote, subject.pdfsTotal, subject.pdfsCurrent])}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="bookmark-lesson">Aula</Label>
            <Input id="bookmark-lesson" name="lessonCode" maxLength={40} defaultValue={subject.bookmarkLessonCode ?? ""} /></div>
          <div className="space-y-1.5"><Label htmlFor="bookmark-pdf">PDF</Label>
            <Input id="bookmark-pdf" name="pdfName" maxLength={200} defaultValue={subject.bookmarkPdfName ?? ""} /></div>
          <div className="space-y-1.5"><Label htmlFor="bookmark-total">Total de PDFs</Label>
            <Input id="bookmark-total" name="pdfsTotal" type="number" required min={0} max={9999} defaultValue={subject.pdfsTotal} /></div>
          <div className="space-y-1.5"><Label htmlFor="bookmark-current">PDFs concluídos</Label>
            <Input id="bookmark-current" name="pdfsCurrent" type="number" required min={0} max={9999} defaultValue={subject.pdfsCurrent} /></div>
        </div>
        <div className="space-y-1.5"><Label htmlFor="bookmark-note">Anotação</Label>
          <textarea id="bookmark-note" name="note" maxLength={2000} defaultValue={subject.bookmarkNote ?? ""}
            className="min-h-20 w-full rounded-md border border-input bg-background p-2 text-sm" /></div>
        <Button type="submit" disabled={action.isPending}>Salvar marcador</Button>
      </form>
    </details>
    <section className={panel} aria-labelledby="topic-list">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="topic-list" className="text-lg font-semibold">{subject.name}</h2>
        <Button onClick={() => { action.reset(); setEditing("new"); }} disabled={action.isPending || query.isPending || query.isError}>Novo tópico</Button>
      </header>
      {editing && <form key={topic?.id ?? "new"} className="space-y-3 rounded-md border border-border p-3" onSubmit={(event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        save("/topics", {
          id: topic?.id, name: fields.get("name"), lessonCode: fields.get("lessonCode"), referenceUrl: fields.get("referenceUrl"),
          sortOrder: Number(fields.get("sortOrder")), totalQuestionsAvailable: Number(fields.get("totalQuestionsAvailable")),
        }, topic ? "Tópico atualizado." : "Tópico cadastrado.", true);
      }}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="topic-name">Nome do tópico</Label>
            <Input id="topic-name" name="name" required maxLength={180} defaultValue={topic?.name} /></div>
          <div className="space-y-1.5"><Label htmlFor="topic-lesson">Aula</Label>
            <Input id="topic-lesson" name="lessonCode" required maxLength={40} defaultValue={topic?.lessonCode} /></div>
          <div className="space-y-1.5"><Label htmlFor="topic-order">Ordem no TQR</Label>
            <Input id="topic-order" name="sortOrder" type="number" required min={0} max={9999}
              defaultValue={topic?.sortOrder ?? Math.min(9999, Math.max(0, ...currentTopics.map(({ sortOrder }) => sortOrder)) + 1)} /></div>
          <div className="space-y-1.5"><Label htmlFor="topic-questions">Questões disponíveis</Label>
            <Input id="topic-questions" name="totalQuestionsAvailable" type="number" required min={0} max={100000} defaultValue={topic?.totalQuestionsAvailable ?? 0} /></div>
        </div>
        <div className="space-y-1.5"><Label htmlFor="topic-url">Link do material (opcional)</Label>
          <Input id="topic-url" name="referenceUrl" type="url" maxLength={2000} defaultValue={topic?.referenceUrl ?? ""} /></div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={action.isPending}>Salvar tópico</Button>
          <Button type="button" variant="outline" disabled={action.isPending} onClick={() => setEditing(null)}>Cancelar</Button>
        </div>
      </form>}
      {query.isPending ? <p role="status" className="text-sm text-muted-foreground">Carregando tópicos…</p>
        : query.isError ? <div role="alert" className="flex flex-wrap items-center gap-2"><p>{query.error.message}</p>
          <Button variant="outline" onClick={() => void query.refetch()}>Tentar novamente</Button></div>
        : currentTopics.length === 0 ? <p className="text-sm text-muted-foreground">Cadastre os tópicos na ordem em que você pretende estudá-los.</p>
        : <ul className="divide-y divide-border">{currentTopics.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="min-w-0 space-y-1 break-words">
            <p className="font-medium">{item.lessonCode} · {item.name}</p>
            <p className="text-sm text-muted-foreground">{item.totalCorrect}/{item.totalResolved} acertos
              {item.lastAccuracyPercent !== null && " · " + item.lastAccuracyPercent + "% no último TQR"}</p>
            {item.segments.length > 0 && <p className="text-sm text-muted-foreground">{item.segments.map((s)=>"Segmento "+(["A","B","C"][s.segment-1] ?? s.segment)+" "+s.correct+"/"+s.resolved).join(" · ")}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{item.webArchived ? "Arquivado" : statusLabel[item.topicStatus]}</Badge>
            <Button size="sm" variant="outline" disabled={action.isPending} onClick={() => { action.reset(); setEditing(item); }}>Editar</Button>
            <Button size="sm" variant="ghost" disabled={action.isPending} onClick={() =>
              save("/topics/" + item.id + "/archive", { archived: !item.webArchived }, item.webArchived ? "Tópico restaurado." : "Tópico arquivado.", true)}>
              {item.webArchived ? "Restaurar" : "Arquivar"}
            </Button>
          </div>
        </li>)}</ul>}
    </section>
  </>;
}
