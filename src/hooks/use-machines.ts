import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  fetchMachine,
  fetchMachines,
  fetchMachinesByCategory,
  type Machine,
  type MachineCategory,
} from "@/lib/andon";

const machinesKey = ["machines"] as const;
const machinesByCategoryKey = (c: MachineCategory) => ["machines", "by-category", c] as const;
const machineKey = (id: number) => ["machines", id] as const;

export function useMachines() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: machinesKey,
    queryFn: fetchMachines,
    refetchInterval: 10_000,
  });

  useEffect(() => {
    const channel = supabase
      .channel(`machines-all-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "machines" },
        () => {
          qc.invalidateQueries({ queryKey: ["machines"] });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [qc]);


  return query;
}

export function useMachinesByCategory(category: MachineCategory) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: machinesByCategoryKey(category),
    queryFn: () => fetchMachinesByCategory(category),
    refetchInterval: 10_000,
  });

  useEffect(() => {
    const channel = supabase
      .channel(`machines-cat-${category}-${Math.random().toString(36).slice(2)}`)

      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "machines" },
        () => {
          qc.invalidateQueries({ queryKey: ["machines"] });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [category, qc]);

  return query;
}

export function useMachine(id: number) {
  const qc = useQueryClient();
  const query = useQuery<Machine | null>({
    queryKey: machineKey(id),
    queryFn: () => fetchMachine(id),
    refetchInterval: 10_000,
  });

  useEffect(() => {
    const channel = supabase
      .channel(`machine-${id}-${Math.random().toString(36).slice(2)}`)

      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "machines", filter: `id=eq.${id}` },
        () => {
          qc.invalidateQueries({ queryKey: machineKey(id) });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, qc]);

  return query;
}
