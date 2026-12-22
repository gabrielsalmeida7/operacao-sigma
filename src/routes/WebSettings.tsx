import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, HardDriveDownload, Settings as SettingsIcon, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  downloadWebBackup,
  requestWebStudy,
  uploadWebBackup,
  WEB_STUDY_QUERY,
  type WebSettingsState,
} from "@/lib/web-study";

const panel = "space-y-4 rounded-lg border border-border bg-card p-5";

export function WebSettings() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [dailyGoalMin, setDailyGoalMin] = useState("60");
  const [checkInEnabled, setCheckInEnabled] = useState(true);
  const [futureTargetDate, setFutureTargetDate] = useState("");
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [backupStatus, setBackupStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);

  const settingsQuery = useQuery({
    queryKey: [...WEB_STUDY_QUERY, "settings"],
    queryFn: () => requestWebStudy<WebSettingsState>("/settings"),
  });

  useEffect(() => {
    if (!settingsQuery.data) return;
    setName(settingsQuery.data.name);
    setDailyGoalMin(String(settingsQuery.data.dailyGoalMin));
    setCheckInEnabled(settingsQuery.data.checkInEnabled);
    setFutureTargetDate(settingsQuery.data.futureTargetDate);
  }, [settingsQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      requestWebStudy<WebSettingsState>("/settings", {
        name: name.trim(),
        dailyGoalMin: Number.parseInt(dailyGoalMin, 10),
        checkInEnabled,
        futureTargetDate: futureTargetDate.trim(),
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData([...WEB_STUDY_QUERY, "settings"], updated);
      void queryClient.invalidateQueries({ queryKey: WEB_STUDY_QUERY });
      setSavedMessage("Configurações salvas.");
      window.setTimeout(() => setSavedMessage(null), 3000);
    },
  });

  async function handleExport() {
    setBackupBusy(true);
    setBackupStatus(null);
    try {
      const blob = await downloadWebBackup();
      const date = new Date().toISOString().slice(0, 10);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `sigma-backup-${date}.db`;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setBackupStatus({ kind: "ok", text: "Backup exportado com sucesso." });
    } catch (error) {
      setBackupStatus({
        kind: "error",
        text: error instanceof Error ? error.message : "Não foi possível exportar o backup.",
      });
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleImportFile(file: File | undefined) {
    if (!file) return;
    const confirmed = window.confirm(
      `Importar "${file.name}" vai substituir todos os dados atuais desta instância web.\n\n`
        + "Uma cópia de segurança automática (sigma.db.bak) é salva no servidor antes da troca. Deseja continuar?",
    );
    if (!confirmed) {
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setBackupBusy(true);
    setBackupStatus(null);
    try {
      await uploadWebBackup(file);
      await queryClient.invalidateQueries();
      setBackupStatus({ kind: "ok", text: "Backup importado e banco restaurado com sucesso." });
    } catch (error) {
      setBackupStatus({
        kind: "error",
        text: error instanceof Error ? error.message : "Não foi possível importar o backup.",
      });
    } finally {
      setBackupBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  if (settingsQuery.isPending) {
    return <p role="status" className="text-muted-foreground">Carregando configurações…</p>;
  }

  if (settingsQuery.isError) {
    return (
      <div role="alert" className={panel}>
        <p>{settingsQuery.error.message}</p>
        <Button variant="outline" onClick={() => void settingsQuery.refetch()}>Tentar novamente</Button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      <header className="space-y-1">
        <p className="text-xs uppercase tracking-widest text-muted-foreground">Sistema</p>
        <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight">
          <SettingsIcon className="h-7 w-7 text-primary" aria-hidden />
          Configurações
        </h1>
      </header>

      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          saveMutation.mutate();
        }}
      >
        <section className={panel}>
          <h2 className="text-lg font-semibold">Perfil e meta de estudo</h2>
          <div className="space-y-2">
            <Label htmlFor="settings-name">Nome do operador</Label>
            <Input
              id="settings-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="settings-daily-goal">Meta diária (minutos)</Label>
            <Input
              id="settings-daily-goal"
              type="number"
              min={5}
              max={1440}
              value={dailyGoalMin}
              onChange={(event) => setDailyGoalMin(event.target.value)}
              required
            />
            <p className="text-xs text-muted-foreground">
              Usada no painel de estudos para mostrar quanto falta hoje e no relatório semanal para contar os dias na meta.
            </p>
          </div>
        </section>

        <section className={panel}>
          <h2 className="text-lg font-semibold">Preferências</h2>
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <Label htmlFor="settings-checkin">Check-in diário</Label>
              <p className="text-xs text-muted-foreground">Mantido sincronizado com o aplicativo desktop.</p>
            </div>
            <Switch
              id="settings-checkin"
              checked={checkInEnabled}
              onCheckedChange={setCheckInEnabled}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="settings-target-date">Data alvo (Meu Futuro)</Label>
            <Input
              id="settings-target-date"
              type="date"
              value={futureTargetDate}
              onChange={(event) => setFutureTargetDate(event.target.value)}
            />
          </div>
        </section>

        {saveMutation.isError && (
          <p role="alert" className="text-sm text-destructive">{saveMutation.error.message}</p>
        )}
        {savedMessage && (
          <p role="status" className="text-sm text-primary">{savedMessage}</p>
        )}

        <Button type="submit" disabled={saveMutation.isPending}>
          {saveMutation.isPending ? "Salvando…" : "Salvar configurações"}
        </Button>
      </form>

      <section className={panel}>
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <HardDriveDownload className="h-5 w-5 text-primary" aria-hidden />
          Backup e migração
        </h2>
        <p className="text-sm text-muted-foreground">
          Exporte um snapshot íntegro do banco SQLite (<code className="rounded bg-muted px-1 py-0.5 text-xs">sigma.db</code>)
          ou importe o arquivo exportado do aplicativo desktop para trazer todo o seu histórico para a web.
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept=".db,.sqlite,.sqlite3"
          className="hidden"
          onChange={(event) => void handleImportFile(event.target.files?.[0])}
        />
        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="outline" disabled={backupBusy} onClick={() => void handleExport()}>
            <Download className="mr-2 h-4 w-4" aria-hidden />
            Exportar backup (.db)
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={backupBusy}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="mr-2 h-4 w-4" aria-hidden />
            Importar backup (.db)
          </Button>
        </div>
        {backupStatus && (
          <p
            role={backupStatus.kind === "error" ? "alert" : "status"}
            className={backupStatus.kind === "error" ? "text-sm text-destructive" : "text-sm text-primary"}
          >
            {backupStatus.text}
          </p>
        )}
      </section>
    </div>
  );
}
