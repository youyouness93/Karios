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
      // The role query is keyed by user id, so a new user fetches its own role.
      // INITIAL_SESSION and token refreshes (re-sent as SIGNED_IN) must not refetch it.
      if (event === "SIGNED_OUT") {
        qc.removeQueries({ queryKey: ["my-role"] });
        clearCachedRoles();
      }
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [qc]);
  return session; // undefined = loading, null = signed out, Session = signed in
}

type MyRole = Awaited<ReturnType<typeof getMyRole>>;
const ROLE_CACHE_PREFIX = "karios_role_";

function readCachedRole(userId: string | undefined): MyRole | undefined {
  if (!userId || typeof window === "undefined") return undefined;
  try {
    const raw = localStorage.getItem(ROLE_CACHE_PREFIX + userId);
    return raw ? (JSON.parse(raw) as MyRole) : undefined;
  } catch {
    return undefined;
  }
}

function writeCachedRole(userId: string, role: MyRole) {
  try {
    localStorage.setItem(ROLE_CACHE_PREFIX + userId, JSON.stringify(role));
  } catch {
    /* private mode */
  }
}

function clearCachedRoles() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(ROLE_CACHE_PREFIX)) localStorage.removeItem(k);
  } catch {
    /* private mode */
  }
}

/**
 * The caller's role and organization. The last known value is kept on the
 * device so the app opens at once; it is refreshed from the server right away
 * (the server checks the role on every call, the cache only drives screens).
 */
export function useMyRole(session: Session | null | undefined) {
  const fetcher = useServerFn(getMyRole);
  const userId = session?.user?.id;
  return useQuery({
    queryKey: ["my-role", userId ?? null],
    queryFn: async () => {
      const role = await fetcher();
      if (userId) writeCachedRole(userId, role);
      return role;
    },
    enabled: !!session,
    initialData: () => readCachedRole(userId),
    initialDataUpdatedAt: 0, // always revalidate the cached value
    staleTime: 60_000,
  });
}
