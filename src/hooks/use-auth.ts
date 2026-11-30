import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { getMyRole } from "@/lib/auth.functions";

export function useSession() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const qc = useQueryClient();
  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (mounted) setSession(data.session);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED" && event !== "INITIAL_SESSION") return;
      setSession(s);
      if (event === "SIGNED_OUT") {
        qc.removeQueries({ queryKey: ["my-role"] });
      } else {
        qc.invalidateQueries({ queryKey: ["my-role"] });
      }
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [qc]);
  return session; // undefined = loading, null = signed out, Session = signed in
}

export function useMyRole(session: Session | null | undefined) {
  const fetcher = useServerFn(getMyRole);
  return useQuery({
    queryKey: ["my-role", session?.user?.id ?? null],
    queryFn: () => fetcher(),
    enabled: !!session,
    staleTime: 60_000,
  });
}
