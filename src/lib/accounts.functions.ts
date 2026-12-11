import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const input = z.object({
  email: z.string().trim().email().max(255),
  nom_complet: z.string().trim().min(1).max(200),
  role: z.enum(["boss", "secretaire", "moderateur", "eleve"]),
  student_id: z.string().uuid().optional(),
});

/** Crée un compte (sans inscription libre). Boss : tous rôles. Secrétaire : accès élève uniquement. */
export const createAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => input.parse(d))
  .handler(async ({ data, context }) => {
    const { data: myRoles } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
    const roles = (myRoles ?? []).map((r) => r.role);
    const isBoss = roles.includes("boss") || roles.includes("admin");
    const allowed = isBoss || (roles.includes("secretaire") && data.role === "eleve");
    if (!allowed) return { ok: false as const, error: "Vous n'avez pas le droit de créer ce compte." };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const email = data.email.toLowerCase();
    let userId: string | undefined;
    const created = await supabaseAdmin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { nom_complet: data.nom_complet },
    });
    if (created.error) {
      if (!/already|registered|exists/i.test(created.error.message)) {
        console.error(created.error);
        return { ok: false as const, error: "Impossible de créer le compte." };
      }
      const { data: prof } = await supabaseAdmin.from("profiles").select("id").eq("email", email).maybeSingle();
      userId = prof?.id;
    } else {
      userId = created.data.user.id;
    }
    if (!userId) return { ok: false as const, error: "Compte introuvable." };
    await supabaseAdmin.from("user_roles").upsert({ user_id: userId, role: data.role }, { onConflict: "user_id,role" });
    if (data.student_id) {
      const { error } = await supabaseAdmin.from("students").update({ user_id: userId }).eq("id", data.student_id);
      if (error) return { ok: false as const, error: "Compte créé, mais lien avec l'étudiant impossible." };
    }
    return { ok: true as const, userId };
  });
