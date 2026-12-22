import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Circle, Pencil, PlayCircle, Plus, Swords, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requestWebStudy, WEB_STUDY_QUERY, type WebLifeArea, type WebQuest, type WebQuestsPayload } from "@/lib/web-study";

const panel = "space-y-4 rounded-lg border border-border bg-card p-5";
type FilterKind = "all" | "pending" | "in_progress" | "overdue" | "done";

const PRIORITY_LABEL: Record<WebQuest["priority"], string> = {
  HIGH: "Alta",
  MEDIUM: "Média",
  LOW: "Baixa",
};

export function WebQuests() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<FilterKind>("all");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [lifeAreaId, setLifeAreaId] = useState("");
  const [priority, setPriority] = useState<WebQuest["priority"]>("MEDIUM");
  const [dueDate, setDueDate] = useState("");
  const [xpReward, setXpReward] = useState("30");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);

  const questsQuery = useQuery({
    queryKey: [...WEB_STUDY_QUERY, "quests"],
    queryFn: () => requestWebStudy<WebQuestsPayload>("/quests"),
  });

  const areasQuery = useQuery({
    queryKey: [...WEB_STUDY_QUERY, "life-areas"],
    queryFn: () => requestWebStudy<WebLifeArea[]>("/life-areas"),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        title: title.trim(),
        description: description.trim() || null,
        lifeAreaId: lifeAreaId ? Number(lifeAreaId) : null,
        priority,
        dueDate: dueDate || null,
        xpReward: Number.parseInt(xpReward, 10) || 30,
      };
      return editingId
        ? requestWebStudy<WebQuestsPayload>(`/quests/${editingId}`, payload)
        : requestWebStudy<WebQuestsPayload>("/quests", payload);
    },
    onSuccess: (next) => {
      queryClient.setQueryData([...WEB_STUDY_QUERY, "quests"], next);
      resetForm();
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: WebQuest["status"] }) =>
      requestWebStudy<WebQuestsPayload>(`/quests/${id}`, { status }),
    onSuccess: (next) => {
      queryClient.setQueryData([...WEB_STUDY_QUERY, "quests"], next);
      void queryClient.invalidateQueries({ queryKey: [...WEB_STUDY_QUERY, "life-areas"] });
      void queryClient.invalidateQueries({ queryKey: [...WEB_STUDY_QUERY, "activity"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => requestWebStudy<WebQuestsPayload>(`/quests/${id}/delete`, {}),
    onSuccess: (next) => {
      queryClient.setQueryData([...WEB_STUDY_QUERY, "quests"], next);
    },
  });

  function resetForm() {
    setTitle("");
    setDescription("");
    setLifeAreaId("");
    setPriority("MEDIUM");
    setDueDate("");
    setXpReward("30");
    setEditingId(null);
    setShowForm(false);
  }

  function startEdit(quest: WebQuest) {
    setEditingId(quest.id);
    setTitle(quest.title);
    setDescription(quest.description ?? "");
    setLifeAreaId(quest.lifeAreaId ? String(quest.lifeAreaId) : "");
    setPriority(quest.priority);
    setDueDate(quest.dueDate ?? "");
    setXpReward(String(quest.xpReward));
    setShowForm(true);
  }

  if (questsQuery.isPending) return <p role="status" className="text-muted-foreground">Carregando quests…</p>;
  if (questsQuery.isError) return <p role="alert" className="text-destructive">{questsQuery.error.message}</p>;

  const { counts, quests } = questsQuery.data;
  const visible = quests.filter((q) => {
    if (filter === "pending") return q.status !== "DONE";
    if (filter === "in_progress") return q.status === "IN_PROGRESS";
    if (filter === "overdue") return q.isOverdue;
    if (filter === "done") return q.status === "DONE";
    return true;
  });

  const tabs: { id: FilterKind; label: string }[] = [
    { id: "all", label: `Todas (${counts.total})` },
    { id: "pending", label: `Abertas (${counts.total - counts.done})` },
    { id: "in_progress", label: `Em progresso (${counts.inProgress})` },
    { id: "overdue", label: `Atrasadas (${counts.overdue})` },
    { id: "done", label: `Concluídas (${counts.done})` },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-muted-foreground">Tarefas & Objetivos</p>
          <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight">
            <Swords className="h-7 w-7 text-primary" aria-hidden />
            Quests
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Tarefas avulsas com prioridade, prazo e vínculo opcional com áreas da vida.
          </p>
        </div>
        <Button onClick={() => { resetForm(); setShowForm(true); }}>
          <Plus className="mr-2 h-4 w-4" aria-hidden />
          Nova quest
        </Button>
      </header>

      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <Button
            key={tab.id}
            size="sm"
            variant={filter === tab.id ? "secondary" : "outline"}
            onClick={() => setFilter(tab.id)}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {showForm && (
        <form
          className={panel}
          onSubmit={(event) => {
            event.preventDefault();
            if (title.trim()) saveMutation.mutate();
          }}
        >
          <h2 className="text-lg font-semibold">{editingId ? "Editar quest" : "Nova quest"}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="quest-title">Título</Label>
              <Input id="quest-title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={140} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="quest-desc">Descrição (opcional)</Label>
              <Input id="quest-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="quest-priority">Prioridade</Label>
              <select
                id="quest-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as WebQuest["priority"])}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="HIGH">Alta</option>
                <option value="MEDIUM">Média</option>
                <option value="LOW">Baixa</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="quest-due">Prazo</Label>
              <Input id="quest-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="quest-area">Área da vida</Label>
              <select
                id="quest-area"
                value={lifeAreaId}
                onChange={(e) => setLifeAreaId(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="">Sem área vinculada</option>
                {(areasQuery.data ?? []).filter((a) => a.isActive).map((area) => (
                  <option key={area.id} value={area.id}>{area.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="quest-xp">Recompensa XP</Label>
              <Input id="quest-xp" type="number" min={0} max={1000} value={xpReward} onChange={(e) => setXpReward(e.target.value)} />
            </div>
          </div>
          {saveMutation.isError && <p role="alert" className="text-sm text-destructive">{saveMutation.error.message}</p>}
          <div className="flex gap-2">
            <Button type="submit" disabled={saveMutation.isPending}>{saveMutation.isPending ? "Salvando…" : "Salvar"}</Button>
            <Button type="button" variant="outline" onClick={resetForm}>Cancelar</Button>
          </div>
        </form>
      )}

      {visible.length === 0 ? (
        <section className={panel}>
          <p className="text-sm text-muted-foreground">Nenhuma quest neste filtro.</p>
        </section>
      ) : (
        <ul className="space-y-3">
          {visible.map((quest) => (
            <li key={quest.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {quest.status === "DONE" ? (
                    <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden />
                  ) : quest.status === "IN_PROGRESS" ? (
                    <PlayCircle className="h-4 w-4 text-sky-400" aria-hidden />
                  ) : (
                    <Circle className="h-4 w-4 text-muted-foreground" aria-hidden />
                  )}
                  <span className={quest.status === "DONE" ? "font-medium line-through text-muted-foreground" : "font-medium"}>
                    {quest.title}
                  </span>
                  <span className="rounded border border-border px-1.5 py-0.5 text-xs text-muted-foreground">
                    {PRIORITY_LABEL[quest.priority]}
                  </span>
                  {quest.lifeAreaName && (
                    <span className="rounded border border-border px-1.5 py-0.5 text-xs text-muted-foreground">
                      {quest.lifeAreaName}
                    </span>
                  )}
                  {quest.dueDate && (
                    <span className={quest.isOverdue ? "text-xs font-medium text-destructive" : "text-xs text-muted-foreground"}>
                      Prazo: {quest.dueDate.split("-").reverse().join("/")}
                    </span>
                  )}
                </div>
                {quest.description && <p className="text-xs text-muted-foreground">{quest.description}</p>}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {quest.status === "NOT_STARTED" && (
                  <Button size="sm" variant="outline" onClick={() => statusMutation.mutate({ id: quest.id, status: "IN_PROGRESS" })}>
                    Iniciar
                  </Button>
                )}
                {quest.status !== "DONE" ? (
                  <Button size="sm" onClick={() => statusMutation.mutate({ id: quest.id, status: "DONE" })}>
                    Concluir
                  </Button>
                ) : (
                  <Button size="sm" variant="outline" onClick={() => statusMutation.mutate({ id: quest.id, status: "NOT_STARTED" })}>
                    Reabrir
                  </Button>
                )}
                <Button variant="ghost" size="sm" onClick={() => startEdit(quest)} aria-label={`Editar ${quest.title}`}>
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (window.confirm(`Remover a quest "${quest.title}"?`)) deleteMutation.mutate(quest.id);
                  }}
                  aria-label={`Remover ${quest.title}`}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
