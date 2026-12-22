import { useQuery } from "@tanstack/react-query";
import { useOutletContext } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  requestWebStudy,
  WEB_STUDY_QUERY,
  type WebActivityItem,
  type WebFutureProjection,
  type WebGamificationSummary,
  type WebHabit,
  type WebLifeArea,
  type WebMandatoryReviewItem,
  type WebStudyArea,
  type WebStudyState,
  type WebStudyWeek,
} from "@/lib/web-study";
import { EditalStatusStrip } from "./EditalStatusStrip";
import { SigmaHeroCard } from "./SigmaHeroCard";
import { TqrCycleBlockCard } from "./TqrCycleBlockCard";
import { WeeklyConsistencyCard } from "./WeeklyConsistencyCard";
import { DailyBoostsRow } from "./DailyBoostsRow";
import { TrackQueueSection } from "./TrackQueueSection";
import { PersonalWidgetsRow } from "./PersonalWidgetsRow";

export function SigmaTechDashboard({ area }: { area: WebStudyArea }) {
  const { active, contests, courses } = useOutletContext<WebStudyState>();

  const reportQuery = useQuery({
    queryKey: [...WEB_STUDY_QUERY, "report", area, null],
    queryFn: () => requestWebStudy<WebStudyWeek>(`/reports/${area}`),
  });
  const gamificationQuery = useQuery({
    queryKey: [...WEB_STUDY_QUERY, "gamification"],
    queryFn: () => requestWebStudy<WebGamificationSummary>("/gamification"),
  });
  const lifeAreasQuery = useQuery({
    queryKey: [...WEB_STUDY_QUERY, "life-areas"],
    queryFn: () => requestWebStudy<WebLifeArea[]>("/life-areas"),
  });
  const habitsQuery = useQuery({
    queryKey: [...WEB_STUDY_QUERY, "habits"],
    queryFn: () => requestWebStudy<WebHabit[]>("/habits"),
  });
  const activityQuery = useQuery({
    queryKey: [...WEB_STUDY_QUERY, "activity"],
    queryFn: () => requestWebStudy<WebActivityItem[]>("/activity?limit=10"),
  });
  const futureQuery = useQuery({
    queryKey: [...WEB_STUDY_QUERY, "future"],
    queryFn: () => requestWebStudy<WebFutureProjection>("/future"),
  });
  const mandatoryQuery = useQuery({
    queryKey: [...WEB_STUDY_QUERY, "mandatory-reviews"],
    queryFn: () => requestWebStudy<WebMandatoryReviewItem[]>("/mandatory-reviews"),
  });

  if (reportQuery.isPending) {
    return <p role="status" className="text-sm text-muted-foreground">Carregando painel Operação Sigma…</p>;
  }
  if (reportQuery.isError) {
    return (
      <div role="alert" className="sigma-tech-card space-y-3 p-5">
        <p className="text-sm text-destructive">{reportQuery.error.message}</p>
        <Button variant="outline" onClick={() => void reportQuery.refetch()}>
          Tentar novamente
        </Button>
      </div>
    );
  }

  const report = reportQuery.data;
  const mandatoryReviews = mandatoryQuery.data ?? [];

  return (
    <div className="space-y-5">
      <EditalStatusStrip editals={contests.editals} mandatoryReviews={mandatoryReviews} today={report.today} />

      <SigmaHeroCard
        area={area}
        report={report}
        contests={contests}
        courses={courses}
        gamification={gamificationQuery.data}
        lifeAreas={lifeAreasQuery.data ?? []}
        habits={habitsQuery.data ?? []}
        activity={activityQuery.data ?? []}
      />

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <TqrCycleBlockCard
            area={area}
            active={active}
            contests={contests}
            courses={courses}
            mandatoryReviews={mandatoryReviews}
          />
        </div>
        <div className="lg:col-span-5">
          <WeeklyConsistencyCard area={area} report={report} gamification={gamificationQuery.data} />
        </div>
      </div>

      <DailyBoostsRow report={report} subjects={contests.subjects} />

      <TrackQueueSection area={area} contests={contests} courses={courses} />

      <PersonalWidgetsRow habits={habitsQuery.data ?? []} future={futureQuery.data} />
    </div>
  );
}
