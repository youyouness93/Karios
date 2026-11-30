import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  fetchTechnicians,
  fetchBreaks,
  fetchActiveTechnicianNames,
  fetchExceptions,
  fetchExceptionBreaks,
} from "@/lib/technicians";
import { fetchRepairHistoryIntersectingDay, toDateParam } from "@/lib/andon";

export function useTechnicians() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["technicians"],
    queryFn: fetchTechnicians,
    refetchInterval: 30_000,
  });

  useEffect(() => {
    const channel = supabase
      .channel("technicians-all")
      .on("postgres_changes", { event: "*", schema: "public", table: "technicians" }, () => {
        qc.invalidateQueries({ queryKey: ["technicians"] });
        qc.invalidateQueries({ queryKey: ["technician-names"] });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [qc]);

  return query;
}

export function useTechnicianBreaks() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["technician-breaks"],
    queryFn: fetchBreaks,
    refetchInterval: 60_000,
  });

  useEffect(() => {
    const channel = supabase
      .channel("technician-breaks-all")
      .on("postgres_changes", { event: "*", schema: "public", table: "technician_breaks" }, () => {
        qc.invalidateQueries({ queryKey: ["technician-breaks"] });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [qc]);

  return query;
}

export function useActiveTechnicianNames() {
  return useQuery({
    queryKey: ["technician-names"],
    queryFn: fetchActiveTechnicianNames,
    staleTime: 30_000,
  });
}

export function useTechnicianExceptions(fromDate?: string, toDate?: string) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["technician-exceptions", fromDate ?? "all", toDate ?? "all"],
    queryFn: () => fetchExceptions(fromDate, toDate),
    refetchInterval: 60_000,
  });

  useEffect(() => {
    const channel = supabase
      .channel("technician-exceptions-all")
      .on("postgres_changes", { event: "*", schema: "public", table: "technician_exceptions" }, () => {
        qc.invalidateQueries({ queryKey: ["technician-exceptions"] });
        qc.invalidateQueries({ queryKey: ["technician-exception-breaks"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "technician_exception_breaks" }, () => {
        qc.invalidateQueries({ queryKey: ["technician-exception-breaks"] });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [qc]);

  return query;
}

export function useExceptionBreaks(exceptionIds: string[]) {
  return useQuery({
    queryKey: ["technician-exception-breaks", [...exceptionIds].sort().join(",")],
    queryFn: () => fetchExceptionBreaks(exceptionIds),
    enabled: exceptionIds.length > 0,
    refetchInterval: 60_000,
  });
}

export function useRepairHistoryForDate(date: Date) {
  const key = toDateParam(date);
  return useQuery({
    queryKey: ["repair-history-day", key],
    queryFn: () => fetchRepairHistoryIntersectingDay(date),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}
