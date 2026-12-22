import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Layers, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requestWebStudy, WEB_STUDY_QUERY, type WebLifeArea } from "@/lib/web-study";

const panel = "space-y-4 rounded-lg border border-border bg-card p-5";
const COLORS = ["#10b981", "#38bdf8", "#f59e0b", "#a78bfa", "#fb7185", "#2dd4bf", "#6366f1", "#fb923c"];

export function WebLifeAreas() {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState("#10b981");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);

  const areasQuery = useQuery({
    queryKey: [...WEB_STUDY_QUERY, "life-areas"],
    queryFn: () => requestWebStudy<WebLifeArea[]>("/life-areas"),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = { name: name.trim(), description: description.trim() || null, color };
      return editingId
        ? requestWebStudy<WebLifeArea[]>(`/life-areas/${editingId}`, payload)
        : requestWebStudy<WebLifeArea[]>("/life-areas", payload);
    },
    onSuccess: (next) => {
      queryClient.setQueryData([...WEB_STUDY_QUERY, "life-areas"], next);
      resetForm();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => requestWebStudy<WebLifeArea[]>(`/life-areas/${id}/delete`, {}),
    onSuccess: (next) => {
      queryClient.setQueryData([...WEB_STUDY_QUERY, "life-areas"], next);
    },
  });

  function resetForm() {
    setName("");
    setDescription("");
    setColor("#10b981");
    setEditingId(null);
    setShowForm(false);
  }

  function startEdit(area: WebLifeArea) {
    setEditingId(area.id);
    setName(area.name);
    setDescription(area.description ?? "");
    setColor(area.color);
    setShowForm(true);
  }

  if (areasQuery.isPending) return <p role="status" className="text-muted-foreground">Carregando áreas da vida…</p>;
  if (areasQuery.isError) return <p role="alert" className="text-destructive">{areasQuery.error.message}</p>;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-muted-foreground">Equilíbrio</p>
          <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight">
            <Layers className="h-7 w-7 text-primary" aria-hidden />
            Áreas da Vida
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Equilíbrio semanal calculado a partir do seu estudo, hábitos e quests por contexto.
          </p>
        </div>
        <Button onClick={() => { resetForm(); setShowForm(true); }}>
          <Plus className="mr-2 h-4 w-4" aria-hidden />
          Nova área
        </Button>
      </header>

      {showForm && (
        <form
          className={panel}
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim()) saveMutation.mutate();
          }}
        >
          <h2 className="text-lg font-semibold">{editingId ? "Editar área" : "Nova área da vida"}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="area-name">Nome</Label>
              <Input id="area-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="area-desc">Descrição</Label>
              <Input id="area-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Cor</Label>
              <div className="flex flex-wrap gap-2">
                {COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setColor(hex)}
                    style={{ backgroundColor: hex }}
                    className={`h-7 w-7 rounded-md border-2 ${color === hex ? "border-foreground scale-110" : "border-transparent"}`}
                    aria-label={`Cor ${hex}`}
                  />
                ))}
              </div>
            </div>
          </div>
          {saveMutation.isError && <p role="alert" className="text-sm text-destructive">{saveMutation.error.message}</p>}
          <div className="flex gap-2">
            <Button type="submit" disabled={saveMutation.isPending}>{saveMutation.isPending ? "Salvando…" : "Salvar"}</Button>
            <Button type="button" variant="outline" onClick={resetForm}>Cancelar</Button>
          </div>
        </form>
      )}

      {deleteMutation.isError && <p role="alert" className="text-sm text-destructive">{deleteMutation.error.message}</p>}

      <div className="grid gap-4 sm:grid-cols-2">
        {areasQuery.data.map((area) => (
          <section key={area.id} className={panel}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ backgroundColor: area.color }} />
                <div>
                  <h2 className="font-semibold">{area.name}</h2>
                  {area.description && <p className="text-xs text-muted-foreground">{area.description}</p>}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <span className="font-mono text-sm font-semibold tabular-nums">{area.score}%</span>
                <Button variant="ghost" size="sm" onClick={() => startEdit(area)} aria-label={`Editar ${area.name}`}>
                  <Pencil className="h-4 w-4" />
                </Button>
                {!area.isProtected && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (window.confirm(`Remover a área "${area.name}"?`)) deleteMutation.mutate(area.id);
                    }}
                    aria-label={`Remover ${area.name}`}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                )}
              </div>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full transition-all" style={{ width: `${area.score}%`, backgroundColor: area.color }} />
            </div>

            <dl className="grid grid-cols-3 gap-2 text-xs text-muted-foreground">
              <div><dt>Estudo (7d)</dt><dd className="font-mono font-medium text-foreground">{area.studyMinutesWeek} min</dd></div>
              <div><dt>Hábitos (7d)</dt><dd className="font-mono font-medium text-foreground">{area.habitsDoneWeek}</dd></div>
              <div><dt>Quests (7d)</dt><dd className="font-mono font-medium text-foreground">{area.questsDoneWeek}</dd></div>
            </dl>
          </section>
        ))}
      </div>
    </div>
  );
}
