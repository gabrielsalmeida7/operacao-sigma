import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { getDb } from "@/lib/db/client";
import { weekKey } from "@/lib/dates";
import { formatMinutes } from "@/lib/utils";
import { getStudyAreaActivity } from "@/lib/reports/study-area";
import { useStudyArea } from "@/stores/studyAreaStore";

const TITLES = { dashboard: "Painel", weekly: "Relatório semanal", history: "Histórico" } as const;

export function StudyAreaOverview({ view }: { view: keyof typeof TITLES }) {
  const { areaId, isProgramming, label, isPending: isAreaPending, isError: isAreaError } = useStudyArea();
  const since = view === "history" ? "" : weekKey();
  const { data: activity = [], isError, isPending } = useQuery({
    queryKey: ["study-area-activity", areaId, since],
    enabled: areaId !== undefined,
    queryFn: async () => areaId === undefined ? [] : getStudyAreaActivity(await getDb(), areaId, since),
  });
  const totals = activity.reduce((sum, day) => ({
    minutes: sum.minutes + day.minutes,
    questions: sum.questions + day.questions,
    correct: sum.correct + day.correct,
  }), { minutes: 0, questions: 0, correct: 0 });

  return (
    <div className="space-y-6 p-8">
      <div>
        <h1 className="text-3xl font-bold">{TITLES[view]} · {label}</h1>
        {view === "dashboard" && (
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-primary">
            <Link className="hover:underline" to="/study">Estudo</Link>
            <Link className="hover:underline" to={isProgramming ? "/projects" : "/cycles"}>
              {isProgramming ? "Projetos" : "Ciclo de estudos"}
            </Link>
            <Link className="hover:underline" to="/knowledge">Disciplinas</Link>
            <Link className="hover:underline" to="/habits">Hábitos</Link>
          </div>
        )}
      </div>

      {isError || isAreaError || (!isAreaPending && areaId === undefined) ? <p role="alert">Não foi possível carregar a atividade desta área.</p>
        : isPending ? <p role="status" className="text-muted-foreground">Carregando atividade…</p>
        : <>
          <section aria-labelledby="area-activity" className="rounded-lg border border-border p-4">
            <h2 id="area-activity" className="mb-3 font-medium">{view === "history" ? "Total registrado" : "Nesta semana"}</h2>
            <dl className="grid gap-4 sm:grid-cols-3">
              <div><dt className="text-sm text-muted-foreground">Tempo de estudo</dt><dd className="text-2xl font-semibold">{formatMinutes(totals.minutes)}</dd></div>
              {!isProgramming && <>
                <div><dt className="text-sm text-muted-foreground">Questões</dt><dd className="text-2xl font-semibold">{totals.questions}</dd></div>
                <div><dt className="text-sm text-muted-foreground">Acertos</dt><dd className="text-2xl font-semibold">{totals.questions ? Math.round(totals.correct / totals.questions * 100) + "%" : "—"}</dd></div>
              </>}
            </dl>
          </section>
          {activity.length === 0 ? <p className="text-muted-foreground">Nenhuma atividade vinculada a esta área no período.</p>
            : view !== "dashboard" && (
              <table className="w-full border-collapse text-left text-sm">
                <thead><tr className="border-b">
                  <th scope="col" className="p-2 font-medium">Data</th>
                  <th scope="col" className="p-2 font-medium">Tempo de estudo</th>
                  {!isProgramming && <th scope="col" className="p-2 font-medium">Questões</th>}
                </tr></thead>
                <tbody>{activity.map((day) => (
                  <tr className="border-b" key={day.date}>
                    <td className="p-2">{day.date.split("-").reverse().join("/")}</td>
                    <td className="p-2 tabular-nums">{formatMinutes(day.minutes)}</td>
                    {!isProgramming && <td className="p-2 tabular-nums">{day.questions}</td>}
                  </tr>
                ))}</tbody>
              </table>
            )}
        </>}
    </div>
  );
}
