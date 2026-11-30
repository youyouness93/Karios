import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getExecutiveOverview } from "@/lib/executive.functions";

/** Plant KPIs over the last `days` days (availability, MTTA, MTTR, MTBF, trend, per machine). */
export function useOverview(days: number) {
  const fn = useServerFn(getExecutiveOverview);
  return useQuery({
    queryKey: ["overview", days],
    queryFn: () => {
      const to = new Date();
      const from = new Date(to.getTime() - days * 86_400_000);
      return fn({ data: { from: from.toISOString(), to: to.toISOString() } });
    },
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
}

export function pctDelta(cur: number | null | undefined, prev: number | null | undefined): number | null {
  if (cur == null || prev == null || prev === 0) return null;
  return ((cur - prev) / prev) * 100;
}
