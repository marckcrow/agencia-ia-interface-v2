import { useQuery } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export const SESSION_QUERY_KEY = ["auth", "session"] as const;

export function useSession() {
  const { data, isLoading } = useQuery<Session | null>({
    queryKey: SESSION_QUERY_KEY,
    queryFn: async () => {
      const { data: sessionData, error } = await supabase.auth.getSession();
      if (error) throw error;
      return sessionData.session;
    },
    staleTime: Infinity,
    gcTime: Infinity,
  });

  return { session: data ?? null, loading: isLoading };
}
