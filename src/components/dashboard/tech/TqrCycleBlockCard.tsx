import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  contestCourseCode,
  requestWebStudy,
  WEB_STUDY_QUERY,
  type WebActiveStudySession,
  type WebContestState,
  type WebMandatoryReviewItem,
  type WebStudyArea,
  type WebStudyCourse,
} from "@/lib/web-study";

interface TqrCycleBlockCardProps {
  area: WebStudyArea;
  active: WebActiveStudySession | null;
  contests: WebContestState;
  courses: WebStudyCourse[];
  mandatoryReviews: WebMandatoryReviewItem[];
}

export function TqrCycleBlockCard({
  area,
  active,
  contests,
  courses,
  mandatoryReviews,
}: TqrCycleBlockCardProps) {
  const queryClient = useQueryClient();
  const isContest = area === "concurso";
  const currentBlock = contests.cycle?.blocks.find(
    (b) => b.blockNumber === contests.cycle?.currentBlockNumber,
  );
  const currentSubject = currentBlock?.disciplineId
    ? contests.subjects.find((s) => s.id === currentBlock.disciplineId) ?? null
    : null;
  const nextCourse =
    courses.find((c) => c.status === "active") ?? courses.find((c) => c.status === "available") ?? null;

  const hasMandatoryReview = Boolean(
    currentSubject && mandatoryReviews.some((r) => r.disciplineId === currentSubject.id),
  );

  const phases = hasMandatoryReview
    ? [
        { label: "00 REVISÃO ERROS", mins: 30, warn: true },
        { label: "01 QUESTÕES GATE", mins: 20, warn: false },
      ]
    : [
        { label: "01 REVISÃO", mins: 8, warn: false },
        { label: "02 TEORIA PDF", mins: 32, warn: false },
        { label: "03 QUESTÕES", mins: 10, warn: false },
      ];

  const [selectedPhaseIdx, setSelectedPhaseIdx] = useState(0);
  const [bookmarkNote, setBookmarkNote] = useState("");
  const [bookmarkSaved, setBookmarkSaved] = useState(false);

  useEffect(() => {
    setBookmarkNote(currentSubject?.bookmarkNote ?? "");
  }, [currentSubject?.id, currentSubject?.bookmarkNote]);

  const bookmarkMutation = useMutation({
    mutationFn: () =>
      requestWebStudy<{ updated: boolean }>(`/subjects/${currentSubject!.id}/bookmark`, {
        bookmarkNote: bookmarkNote.trim(),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: WEB_STUDY_QUERY });
      setBookmarkSaved(true);
      window.setTimeout(() => setBookmarkSaved(false), 2500);
    },
  });

  const hasActiveInArea = active?.area === area;
  const studyUrl = hasActiveInArea
    ? `/study?${new URLSearchParams({ area: active!.area, modo: active!.mode }).toString()}`
    : isContest
      ? `/study?area=concurso&modo=tqr${currentBlock?.disciplineId ? `&disciplina=${contestCourseCode(currentBlock.disciplineId)}` : ""}`
      : `/study${nextCourse ? `?disciplina=${nextCourse.code}` : ""}`;

  const activePhase = phases[Math.min(selectedPhaseIdx, phases.length - 1)];
  const totalMins = contests.cycle?.sessionMinutes ?? 50;

  return (
    <section className="sigma-tech-card sigma-tech-card-active flex flex-col justify-between p-5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-primary">
              {isContest
                ? `BLOCO ATUAL · VOLTA ${contests.cycle?.currentLap ?? 1} (${contests.cycle?.currentBlockNumber ?? 1}/${contests.cycle?.blocks.length ?? 12})`
                : "PRÓXIMA SESSÃO · SIGMA 2.0"}
            </p>
            <h2 className="mt-1 text-xl font-bold">
              {hasActiveInArea ? "Sessão em Andamento" : isContest ? "Sessão TQR de Hoje" : "Estudo de Programação"}
            </h2>
          </div>
          <span className="rounded-lg border border-primary/35 bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">
            {totalMins} min
          </span>
        </div>

        <div className="mt-4 grid items-center gap-5 sm:grid-cols-[minmax(0,1fr)_144px]">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-lg border border-border bg-secondary/40 px-2.5 py-1 text-xs font-bold text-muted-foreground">
              {isContest
                ? `${currentSubject?.name ?? currentBlock?.disciplineName ?? "Configure seu ciclo"} · ${currentSubject?.studyPhase ?? "CICLO"}`
                : nextCourse
                  ? `${nextCourse.code} · ${nextCourse.hours}h`
                  : "Grade Sigma 2.0"}
            </div>

            <p className="text-lg font-bold leading-snug">
              {hasActiveInArea
                ? active!.disciplineName
                : isContest
                  ? currentBlock?.thematicFocus || currentSubject?.bookmarkPdfName || currentSubject?.name || "Nenhum bloco configurado"
                  : nextCourse?.name ?? "Consulte a grade de Programação"}
            </p>

            {isContest && (
              <div className={`grid gap-1.5 ${phases.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
                {phases.map((p, idx) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setSelectedPhaseIdx(idx)}
                    className={`rounded-xl border px-2.5 py-2 text-left transition-colors ${
                      idx === selectedPhaseIdx
                        ? p.warn
                          ? "border-rose-500/60 bg-rose-500/15 text-rose-300"
                          : "border-primary/55 bg-primary/15 text-primary"
                        : "border-border bg-secondary/30 text-muted-foreground hover:border-border"
                    }`}
                  >
                    <span className="block text-[9.5px] font-bold opacity-80">{p.label}</span>
                    <span className="block text-xs font-extrabold">{p.mins} min</span>
                  </button>
                ))}
              </div>
            )}

            {isContest && currentSubject && (
              <form
                className="flex items-center gap-2 rounded-xl border border-dashed border-border bg-secondary/30 px-3 py-1.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  bookmarkMutation.mutate();
                }}
              >
                <span className="shrink-0 text-[10px] font-bold text-primary">🔖 ONDE PAREI:</span>
                <input
                  value={bookmarkNote}
                  onChange={(e) => setBookmarkNote(e.target.value)}
                  placeholder="Ex: Aula 04 · p. 47 · Art. 113 CTN"
                  className="min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground/60"
                />
                <button
                  type="submit"
                  disabled={bookmarkMutation.isPending}
                  className="rounded-md border border-border bg-secondary px-2 py-1 text-[10px] font-bold hover:border-primary hover:text-primary"
                >
                  {bookmarkSaved ? "✓" : "Salvar"}
                </button>
              </form>
            )}
          </div>

          <div className="relative mx-auto h-36 w-36 shrink-0">
            <svg viewBox="0 0 144 144" className="h-full w-full -rotate-90">
              <circle cx="72" cy="72" r="60" fill="none" stroke="hsl(var(--secondary))" strokeWidth="8" />
              <circle
                cx="72"
                cy="72"
                r="60"
                fill="none"
                stroke={hasMandatoryReview ? "#f43f5e" : "hsl(var(--primary))"}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 60}
                strokeDashoffset={2 * Math.PI * 60 * 0.2}
              />
            </svg>
            <div className="absolute inset-0 grid place-items-center text-center">
              <div>
                <span className="text-2xl font-extrabold tabular-nums">
                  {String(isContest ? activePhase.mins : totalMins).padStart(2, "0")}:00
                </span>
                <span className="block text-[9px] uppercase tracking-widest text-muted-foreground">
                  {isContest ? activePhase.label.replace(/^\d+\s*/, "") : "FOCO"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <Button asChild>
          <Link to={studyUrl}>
            {hasActiveInArea ? "▶ Retomar sessão" : isContest ? "▶ Iniciar sessão TQR" : "▶ Iniciar estudo"}
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link to={isContest ? "/cycles" : "/knowledge"}>{isContest ? "Ver fila do ciclo" : "Ver grade"}</Link>
        </Button>
      </div>
    </section>
  );
}
