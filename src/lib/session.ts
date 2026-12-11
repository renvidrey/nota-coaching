import { supabase } from "@/integrations/supabase/client";

export type AppRole = "admin" | "boss" | "secretaire" | "moderateur" | "eleve";

export interface SessionInfo {
  userId: string;
  email: string;
  roles: AppRole[];
}

export async function loadSession(): Promise<SessionInfo | null> {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) return null;
  const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", user.id);
  return { userId: user.id, email: user.email ?? "", roles: (roles ?? []).map((r) => r.role as AppRole) };
}

export const can = {
  finance: (r: AppRole[]) => r.includes("admin") || r.includes("boss") || r.includes("secretaire"),
  staff: (r: AppRole[]) => r.some((x) => x !== "eleve"),
  boss: (r: AppRole[]) => r.includes("admin") || r.includes("boss"),
};
