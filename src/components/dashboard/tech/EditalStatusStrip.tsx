import { Link } from "react-router-dom";
import type { WebContestEdital, WebMandatoryReviewItem } from "@/lib/web-study";

interface EditalStatusStripProps {
  editals: WebContestEdital[];
  mandatoryReviews: WebMandatoryReviewItem[];
  today: string;
}

export function EditalStatusStrip({ editals, mandatoryReviews, today }: EditalStatusStripProps) {
  const nearest = [...editals].sort((a, b) => a.examDate.localeCompare(b.examDate))[0] ?? null;
  const daysRemaining = nearest
    ? Math.max(
        0,
        Math.ceil(
          (new Date(`${nearest.examDate}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime()) / 86_400_000,
        ),
      )
    : null;

  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-gradient-to-r from-primary/10 via-card to-card px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="rounded-lg border border-primary/40 bg-primary/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-primary">
          EDITAL_ATIVO
        </span>
        {nearest ? (
          <>
            <div>
              <p className="text-sm font-bold">{nearest.name}</p>
              <p className="text-[11px] text-muted-foreground">
                Prova em {nearest.examDate.split("-").reverse().join("/")}
                {nearest.organ ? ` · ${nearest.organ}` : ""}
              </p>
            </div>
            <span className="rounded-lg border border-border bg-secondary/60 px-2.5 py-1 text-xs font-bold tabular-nums">
              {daysRemaining} dias restantes
            </span>
          </>
        ) : (
          <Link to="/editals" className="text-xs text-muted-foreground hover:text-primary hover:underline">
            Nenhum edital ativo — cadastrar edital alvo →
          </Link>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {mandatoryReviews.length > 0 ? (
          mandatoryReviews.slice(0, 3).map((item) => (
            <Link
              key={item.topicId}
              to="/study?area=concurso&modo=tqr"
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-300 transition-colors hover:bg-rose-500/25"
            >
              <span>⚠ REVISÃO OBRIGATÓRIA: {item.disciplineName}</span>
              {item.lastAccuracyPercent !== null && <span>({item.lastAccuracyPercent}%)</span>}
            </Link>
          ))
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-bold text-primary">
            ✓ Sem revisões obrigatórias pendentes
          </span>
        )}
      </div>
    </section>
  );
}
