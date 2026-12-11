import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const DEV_EMAIL = "ekoulepaulpatrice@gmail.com";

/** Crée le compte développeur (rôle admin) s'il n'existe pas encore. Aucun autre email n'est accepté. */
export const ensureDevAccount = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ email: z.string().trim().toLowerCase() }).parse(d))
  .handler(async ({ data }) => {
    if (data.email !== DEV_EMAIL) return { ok: false as const };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const created = await supabaseAdmin.auth.admin.createUser({
      email: DEV_EMAIL,
      email_confirm: true,
      user_metadata: { nom_complet: "Développeur" },
    });
    let userId = created.data.user?.id;
    if (!userId) {
      const { data: prof } = await supabaseAdmin.from("profiles").select("id").eq("email", DEV_EMAIL).maybeSingle();
      userId = prof?.id;
    }
    if (userId) {
      await supabaseAdmin.from("user_roles").upsert({ user_id: userId, role: "admin" }, { onConflict: "user_id,role" });
    }
    return { ok: true as const };
  });
