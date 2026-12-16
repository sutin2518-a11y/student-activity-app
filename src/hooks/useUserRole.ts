import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export interface UserProfile {
  id: string;
  student_id_card?: string;
  full_name?: string;
  grade_level?: string;
  classroom?: string;
  no?: string;
  role: "student" | "teacher" | "admin";
}

export function useUserRole() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let mounted = true, seq = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    async function getProfile() {
      const current = ++seq;
      controller?.abort();
      const abort = new AbortController(); controller = abort;
      setProfile(null); setLoading(true);
      try {
        const {data, error} = await supabase.auth.getSession();
        if (error || !data.session?.access_token) return;
        const response = await fetch("/api/profile/me", {headers: {Authorization: `Bearer ${data.session.access_token}`}, cache: "no-store", signal: abort.signal});
        if (!response.ok) return;
        const body = await response.json();
        if (mounted && current === seq && body?.profile) setProfile(body.profile as UserProfile);
      } catch { /* Fail closed, including aborted requests. */ }
      finally { if (mounted && current === seq) setLoading(false); }
    }
    void getProfile();
    const {data: {subscription}} = supabase.auth.onAuthStateChange(event => {
      if (!["SIGNED_IN", "SIGNED_OUT", "USER_UPDATED"].includes(event)) return;
      ++seq; controller?.abort(); clearTimeout(timer); setProfile(null); setLoading(true);
      if (event === "SIGNED_OUT") {setLoading(false); return;}
      timer = setTimeout(() => {if (mounted) void getProfile();}, 0);
    });
    return () => {mounted = false; ++seq; controller?.abort(); clearTimeout(timer); subscription.unsubscribe();};
  }, []);
  return {profile, loading, isStudent: profile?.role === "student", isTeacher: profile?.role === "teacher", isAdmin: profile?.role === "admin"};
}
