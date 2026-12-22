import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDateBR } from "@/lib/dates";
import { requestWebStudy, WEB_STUDY_QUERY } from "@/lib/web-study";
import type { WebProgrammingProject, WebProgrammingProjects, WebProjectCourse, WebProjectTask } from "@/lib/web-projects";

const projectsKey = [...WEB_STUDY_QUERY, "programming-projects"] as const;
const panel = "space-y-4 rounded-lg border border-border bg-card p-4 sm:p-5";
const selectClass = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const statusLabels = { NOT_STARTED: "A iniciar", IN_PROGRESS: "Em andamento", DONE: "Concluído" };

function useProjectAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ path, body }: { path: string; body: object }) => requestWebStudy<{ id: number }>(path, body),
    onSuccess: () => client.invalidateQueries({ queryKey: projectsKey }),
  });
}

function ProjectEditor({ project, courses, close }: {
  project: WebProgrammingProject | null; courses: WebProjectCourse[]; close: (saved: boolean) => void;
}) {
  const action = useProjectAction();
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    action.mutate({
      path: "/projects", body: {
        id: project?.id, title: fields.get("title"), description: fields.get("description"),
        courseCode: fields.get("courseCode"), dueDate: fields.get("dueDate"), priority: fields.get("priority"),
      },
    }, { onSuccess: () => close(true) });
  }
  return <form className={panel} onSubmit={save}>
    <h2 className="text-lg font-semibold">{project ? "Editar projeto" : "Novo projeto"}</h2>
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1.5"><Label htmlFor="project-title">Título</Label>
        <Input id="project-title" name="title" autoFocus required maxLength={160} defaultValue={project?.title} /></div>
      <div className="space-y-1.5"><Label htmlFor="project-course">Disciplina (opcional)</Label>
        <select id="project-course" name="courseCode" className={selectClass} defaultValue={project?.courseCode ?? ""}>
          <option value="">Sem disciplina vinculada</option>
          {courses.map(({ courseCode, name }) => <option key={courseCode} value={courseCode}>{courseCode} · {name}</option>)}
        </select></div>
      <div className="space-y-1.5"><Label htmlFor="project-due">Prazo (opcional)</Label>
        <Input id="project-due" name="dueDate" type="date" min="1900-01-01" defaultValue={project?.dueDate?.slice(0, 10) ?? ""} /></div>
      <div className="space-y-1.5"><Label htmlFor="project-priority">Prioridade</Label>
        <select id="project-priority" name="priority" className={selectClass} defaultValue={project?.priority ?? "MEDIUM"}>
          <option value="LOW">Baixa</option><option value="MEDIUM">Média</option><option value="HIGH">Alta</option>
        </select></div>
    </div>
    <div className="space-y-1.5"><Label htmlFor="project-description">Descrição (opcional)</Label>
      <textarea id="project-description" name="description" maxLength={3000} defaultValue={project?.description ?? ""}
        className="min-h-20 w-full rounded-md border border-input bg-background p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" /></div>
    {action.error && <p role="alert" className="text-sm text-destructive">{action.error.message}</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="submit" disabled={action.isPending}>{action.isPending ? "Salvando…" : "Salvar projeto"}</Button>
      <Button type="button" variant="outline" disabled={action.isPending} onClick={() => close(false)}>Cancelar</Button>
    </div>
  </form>;
}

function ProjectCard({ project, edit }: { project: WebProgrammingProject; edit: () => void }) {
  const [editingTask, setEditingTask] = useState<WebProjectTask | null>(null);
  const action = useProjectAction();
  const closed = project.status === "DONE";
  const completed = project.tasks.filter((task) => task.status === "DONE").length;
  const total = project.tasks.length;
  const path = "/projects/" + project.id;

  function saveTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const title = new FormData(form).get("title");
    action.mutate({ path: path + "/tasks", body: { title, id: editingTask?.id } }, {
      onSuccess: () => { form.reset(); setEditingTask(null); },
    });
  }

  return <article className={panel} aria-labelledby={"project-heading-" + project.id}>
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 space-y-1 break-words">
        <h3 id={"project-heading-" + project.id} className="text-lg font-semibold">{project.title}</h3>
        {project.courseCode && <p className="text-sm text-muted-foreground">{project.courseCode} · {project.courseName}
          <Link className="ml-2 text-primary underline underline-offset-2" to={"/study?disciplina=" + encodeURIComponent(project.courseCode)}>Estudar</Link>
        </p>}
        {project.dueDate && <p className="text-sm text-muted-foreground">Prazo até {formatDateBR(project.dueDate)}</p>}
        {closed && project.completedAt && <p className="text-sm text-muted-foreground">Concluído em {formatDateBR(project.completedAt)}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Badge variant={closed ? "secondary" : "outline"}>{statusLabels[project.status]}</Badge>
        {project.priority === "HIGH" && <Badge variant="outline">Prioridade alta</Badge>}
        {project.priority === "LOW" && <Badge variant="outline">Prioridade baixa</Badge>}
      </div>
    </header>
    {project.description && <p className="max-w-prose whitespace-pre-wrap break-words text-sm">{project.description}</p>}
    {total > 0 && <div className="space-y-1.5">
      <p className="text-sm text-muted-foreground tabular-nums">{completed} de {total} subtarefas concluídas</p>
      <div role="progressbar" aria-label="Progresso das subtarefas" aria-valuemin={0} aria-valuemax={total} aria-valuenow={completed} className="h-1.5 rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary" style={{ width: completed * 100 / total + "%" }} />
      </div>
    </div>}

    <details className="space-y-3 border-t border-border pt-3">
      <summary className="cursor-pointer text-sm font-medium">Subtarefas{total ? " (" + total + ")" : ""}</summary>
      {total === 0 && <p className="text-sm text-muted-foreground">Nenhuma subtarefa cadastrada.</p>}
      {total > 0 && <ul className="divide-y divide-border">
        {project.tasks.map((task) => {
          const done = task.status === "DONE";
          return <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <label className="flex min-w-0 cursor-pointer items-start gap-2 text-sm">
              <input type="checkbox" className="mt-0.5 accent-primary" checked={done} disabled={closed || action.isPending} onChange={(event) => action.mutate({
                path: path + "/tasks/" + task.id + "/status", body: { completed: event.target.checked },
              })} />
              <span className={done ? "break-words text-muted-foreground line-through" : "break-words"}>{task.title}</span>
            </label>
            {!closed && <Button type="button" size="sm" variant="ghost" disabled={action.isPending} onClick={() => setEditingTask(task)}>
              Editar subtarefa
            </Button>}
          </li>;
        })}
      </ul>}
      {!closed && <form onSubmit={saveTask} key={editingTask?.id ?? "new"} className="space-y-1.5">
        <Label htmlFor={"task-title-" + project.id}>{editingTask ? "Editar título da subtarefa" : "Nova subtarefa"}</Label>
        <div className="flex flex-wrap items-center gap-2">
          <Input id={"task-title-" + project.id} name="title" required maxLength={160} defaultValue={editingTask?.title} className="min-w-0 basis-48 grow" />
          <Button type="submit" disabled={action.isPending}>{editingTask ? "Salvar subtarefa" : "Adicionar subtarefa"}</Button>
          {editingTask && <Button type="button" variant="ghost" onClick={() => setEditingTask(null)}>Cancelar</Button>}
        </div>
      </form>}
    </details>
    {action.error && <p role="alert" className="text-sm text-destructive">{action.error.message}</p>}
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant="outline" onClick={edit} disabled={action.isPending}>Editar projeto</Button>
      <Button size="sm" variant={closed ? "outline" : "default"} disabled={action.isPending || (!closed && completed < total)}
        onClick={() => action.mutate({ path: path + "/status", body: { completed: !closed } })}>
        {closed ? "Reabrir projeto" : "Concluir projeto"}
      </Button>
      {!closed && completed < total && <span className="text-sm text-muted-foreground">Conclua todas as subtarefas para finalizar o projeto.</span>}
    </div>
  </article>;
}

export function WebProgrammingProjectsPage() {
  const [filter, setFilter] = useState<"active" | "done">("active");
  const [editing, setEditing] = useState<WebProgrammingProject | "new" | null>(null);
  const query = useQuery({ queryKey: projectsKey, queryFn: () => requestWebStudy<WebProgrammingProjects>("/projects") });
  const projects = query.data?.projects ?? [];
  const visible = projects.filter((project) => filter === "done" ? project.status === "DONE" : project.status !== "DONE");

  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-bold tracking-tight">Projetos de Programação</h1>
      {query.data && !editing && <Button onClick={() => setEditing("new")}>Novo projeto</Button>}
    </header>
    {query.isPending ? <p role="status" className="text-sm text-muted-foreground">Carregando projetos…</p>
      : query.isError ? <div role="alert" className={panel}>
        <p>{query.error.message}</p><Button variant="outline" onClick={() => void query.refetch()}>Tentar novamente</Button>
      </div> : <>
        {editing && <ProjectEditor key={editing === "new" ? "new" : editing.id}
          project={editing === "new" ? null : editing} courses={query.data.courses} close={(saved) => { if (saved && editing === "new") setFilter("active"); setEditing(null); }} />}
        <section className="space-y-3" aria-labelledby="programming-project-list">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="programming-project-list" className="mr-2 text-lg font-semibold">Seus projetos</h2>
            <Button size="sm" variant={filter === "active" ? "secondary" : "outline"} aria-pressed={filter === "active"} onClick={() => setFilter("active")}>Ativos</Button>
            <Button size="sm" variant={filter === "done" ? "secondary" : "outline"} aria-pressed={filter === "done"} onClick={() => setFilter("done")}>Concluídos</Button>
          </div>
          {visible.length === 0
            ? <p className="text-sm text-muted-foreground">{filter === "done" ? "Nenhum projeto concluído." : "Crie um projeto para acompanhar as entregas da sua formação."}</p>
            : visible.map((project) => <ProjectCard key={project.id} project={project} edit={() => setEditing(project)} />)}
        </section>
      </>}
  </div>;
}
