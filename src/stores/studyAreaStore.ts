import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useQuery } from "@tanstack/react-query";
import { getLifeAreas } from "@/lib/db/repositories/lifeAreas";

export const STUDY_AREAS = [
  { slug: "geral", label: "Geral" },
  { slug: "concurso", label: "Concursos" },
  { slug: "programacao", label: "Programação" },
] as const;

type StudyArea = (typeof STUDY_AREAS)[number]["slug"];

export const useStudyAreaStore = create<{
  area: StudyArea;
  setArea: (area: StudyArea) => void;
}>()(persist((set) => ({
  area: "geral",
  setArea: (area) => set({ area }),
}), { name: "sigma-study-area" }));

export function useStudyArea() {
  const area = useStudyAreaStore((state) => state.area);
  const { data: lifeAreas = [], isPending, isError } = useQuery({
    queryKey: ["life-areas", "study-selector"],
    queryFn: getLifeAreas,
  });
  const areaId = lifeAreas.find((item) => item.slug === area)?.id;
  return {
    areaId,
    isPending,
    isError,
    isGeneral: area === "geral",
    isProgramming: area === "programacao",
    label: STUDY_AREAS.find((item) => item.slug === area)?.label ?? "Geral",
  };
}
