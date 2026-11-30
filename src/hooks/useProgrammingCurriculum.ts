import { useQuery } from "@tanstack/react-query";
import { getDb } from "@/lib/db/client";
import { getProgrammingCurriculum } from "@/lib/db/programming-curriculum";

export const PROGRAMMING_CURRICULUM_QUERY = ["programming-curriculum"] as const;

export function useProgrammingCurriculum() {
  return useQuery({
    queryKey: PROGRAMMING_CURRICULUM_QUERY,
    queryFn: async () => getProgrammingCurriculum(await getDb()),
  });
}
