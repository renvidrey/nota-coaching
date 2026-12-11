import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { FlaskConical, History, Settings, ShieldCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Empty, Field, PageHeader, Pill } from "@/components/nota/ui";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createAccount } from "@/lib/accounts.functions";
import { formatDate, formatXAF } from "@/lib/format";
import { can, type AppRole } from "@/lib/session";

export const Route = createFileRoute("/_authenticated/equipe")({
  head: () => ({
    meta: [
      { title: "Équipe — Nota Coachings" },
      { name: "description", content: "Gestion des comptes, paramètres et journal d'audit." },
    ],
  }),
  component: TeamPage,
});

const roleLabels: Record<AppRole, string> = {
  admin: "Admin (développeur)",
  boss: "Boss",
  secretaire: "Secrétaire",
  moderateur: "Modérateur",
  eleve: "Élève",
};

const TEST_ROLE_ACCOUNTS: { email: string; nom_complet: string; role: AppRole }[] = [
  { email: "boss@test.notacoachings.com", nom_complet: "Test Boss Nota", role: "boss" },
  {
    email: "secretaire@test.notacoachings.com",
    nom_complet: "Test Secrétaire Nota",
    role: "secretaire",
  },
  {
    email: "moderateur@test.notacoachings.com",
    nom_complet: "Test Modérateur Nota",
    role: "moderateur",
  },
  { email: "eleve@test.notacoachings.com", nom_complet: "Test Élève Nota", role: "eleve" },
];

function TeamPage() {
  const { session } = Route.useRouteContext();
  const qc = useQueryClient();
  const isBoss = can.boss(session.roles);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [form, setForm] = useState<{
    nom_complet: string;
    email: string;
    role: AppRole;
    student_id: string;
  }>({
    nom_complet: "",
    email: "",
    role: "secretaire",
    student_id: "",
  });
  const [creating, setCreating] = useState(false);

  const [prixRenouvellement, setPrixRenouvellement] = useState("25000");
  const [dureeGrace, setDureeGrace] = useState("7");
  const [savingSettings, setSavingSettings] = useState(false);
  const [seedingTests, setSeedingTests] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["equipe"],
    enabled: isBoss,
    queryFn: async () => {
      const [rolesRes, profRes, stuRes, setRes, auditRes] = await Promise.all([
        supabase.from("user_roles").select("*"),
        supabase.from("profiles").select("*").order("created_at", { ascending: false }),
        supabase.from("students").select("id, nom_complet, email, user_id").order("nom_complet"),
        supabase.from("settings").select("*").eq("id", 1).maybeSingle(),
        supabase.from("audit_log").select("*").order("date", { ascending: false }).limit(20),
      ]);
      if (rolesRes.error) throw rolesRes.error;
      if (profRes.error) throw profRes.error;
      if (stuRes.error) throw stuRes.error;
      if (setRes.error) throw setRes.error;
      if (auditRes.error) throw auditRes.error;

      return {
        roles: rolesRes.data ?? [],
        profiles: profRes.data ?? [],
        students: stuRes.data ?? [],
        settings: setRes.data ?? { id: 1, prix_renouvellement: 25000, duree_grace_jours: 7 },
        audit: auditRes.data ?? [],
      };
    },
  });

  useEffect(() => {
    if (!data?.settings) return;
    setPrixRenouvellement(String(data.settings.prix_renouvellement));
    setDureeGrace(String(data.settings.duree_grace_jours));
  }, [data?.settings]);

  const members = useMemo(() => {
    if (!data) return [];
    const profileMap = new Map(data.profiles.map((p) => [p.id, p]));
    const byUser = new Map<
      string,
      { userId: string; nom: string; email: string; roles: AppRole[] }
    >();
    for (const r of data.roles) {
      const prof = profileMap.get(r.user_id);
      const cur = byUser.get(r.user_id) ?? {
        userId: r.user_id,
        nom: prof?.nom_complet || "Sans nom",
        email: prof?.email || "—",
        roles: [],
      };
      cur.roles.push(r.role as AppRole);
      byUser.set(r.user_id, cur);
    }
    return [...byUser.values()];
  }, [data]);

  const unlinkedStudents = useMemo(
    () => (data?.students ?? []).filter((s) => !s.user_id),
    [data?.students],
  );

  const profileMap = useMemo(
    () => new Map((data?.profiles ?? []).map((p) => [p.id, p])),
    [data?.profiles],
  );

  if (!isBoss) {
    return (
      <>
        <PageHeader title="Équipe" />
        <Empty>Cet écran est réservé au rôle Boss.</Empty>
      </>
    );
  }

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const payload = {
        email: form.email.trim().toLowerCase(),
        nom_complet: form.nom_complet.trim(),
        role: form.role,
        ...(form.role === "eleve" && form.student_id ? { student_id: form.student_id } : {}),
      };
      const res = await createAccount({ data: payload });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Compte créé pour ${payload.email}. Connexion disponible sur /auth.`);
      setInviteOpen(false);
      setForm({ nom_complet: "", email: "", role: "secretaire", student_id: "" });
      qc.invalidateQueries({ queryKey: ["equipe"] });
      qc.invalidateQueries({ queryKey: ["students"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de la création.");
    } finally {
      setCreating(false);
    }
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    const prix = Math.round(Number(prixRenouvellement));
    const grace = Math.round(Number(dureeGrace));
    if (!Number.isFinite(prix) || prix < 0 || !Number.isFinite(grace) || grace < 0) {
      toast.error("Valeurs invalides.");
      return;
    }
    setSavingSettings(true);
    const { error } = await supabase
      .from("settings")
      .update({ prix_renouvellement: prix, duree_grace_jours: grace })
      .eq("id", 1);
    setSavingSettings(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Paramètres enregistrés");
    qc.invalidateQueries({ queryKey: ["equipe"] });
    qc.invalidateQueries({ queryKey: ["settings"] });
    qc.invalidateQueries({ queryKey: ["memberships"] });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Équipe & Accès"
        subtitle="Comptes autorisés (aucune inscription publique)"
        action={
          <Button className="h-11" onClick={() => setInviteOpen(true)}>
            <UserPlus className="size-4" /> Inviter
          </Button>
        }
      />

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <ShieldCheck className="size-5 text-primary" /> Comptes actifs
        </h2>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Chargement…</p>
        ) : members.length === 0 ? (
          <Empty>Aucun compte configuré.</Empty>
        ) : (
          <div className="divide-y overflow-hidden rounded-2xl border bg-card">
            {members.map((m) => (
              <div key={m.userId} className="flex items-center justify-between gap-3 px-4 py-3.5">
                <div className="min-w-0">
                  <div className="truncate font-semibold">{m.nom}</div>
                  <div className="truncate text-xs text-muted-foreground">{m.email}</div>
                </div>
                <div className="flex flex-wrap justify-end gap-1.5">
                  {m.roles.map((r) => (
                    <Pill
                      key={r}
                      kind={r === "boss" ? "actif" : r === "eleve" ? "reservee" : "valide"}
                    >
                      {roleLabels[r] ?? r}
                    </Pill>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Settings className="size-5 text-primary" /> Paramètres abonnements
        </h2>
        <form onSubmit={saveSettings} className="space-y-4 rounded-2xl border bg-card p-4">
          <div className="grid grid-cols-2 gap-3">
            <Field
              label="Renouvellement (XAF)"
              hint={`Actuel : ${formatXAF(data?.settings.prix_renouvellement)}`}
            >
              <Input
                required
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                className="h-12"
                value={prixRenouvellement}
                onChange={(e) => setPrixRenouvellement(e.target.value)}
              />
            </Field>
            <Field label="Période de grâce (jours)">
              <Input
                required
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                className="h-12"
                value={dureeGrace}
                onChange={(e) => setDureeGrace(e.target.value)}
              />
            </Field>
          </div>
          <Button type="submit" variant="outline" className="h-11 w-full" disabled={savingSettings}>
            {savingSettings ? "Enregistrement…" : "Enregistrer les paramètres"}
          </Button>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <FlaskConical className="size-5 text-primary" /> Comptes de test (4 rôles)
        </h2>
        <div className="space-y-3 rounded-2xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">
            Emails de test prêts pour tester chaque rôle par lien magique sur /auth :
          </p>
          <ul className="space-y-1.5 text-xs">
            {TEST_ROLE_ACCOUNTS.map((acc) => (
              <li
                key={acc.email}
                className="flex items-center justify-between gap-2 rounded-lg bg-muted/50 px-3 py-2"
              >
                <span className="truncate font-mono">{acc.email}</span>
                <Pill
                  kind={
                    acc.role === "boss" ? "actif" : acc.role === "eleve" ? "reservee" : "valide"
                  }
                >
                  {roleLabels[acc.role]}
                </Pill>
              </li>
            ))}
          </ul>
          <Button
            type="button"
            variant="outline"
            className="h-11 w-full"
            disabled={seedingTests}
            onClick={async () => {
              setSeedingTests(true);
              let okCount = 0;
              for (const acc of TEST_ROLE_ACCOUNTS) {
                try {
                  const res = await createAccount({ data: acc });
                  if (res.ok) okCount += 1;
                  else toast.error(`${acc.email} : ${res.error}`);
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : `Erreur pour ${acc.email}`);
                }
              }
              setSeedingTests(false);
              if (okCount > 0) {
                toast.success(`${okCount} compte(s) de test prêt(s)`);
                qc.invalidateQueries({ queryKey: ["equipe"] });
              }
            }}
          >
            {seedingTests
              ? "Création des comptes de test…"
              : "Créer / vérifier les 4 comptes de test"}
          </Button>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <History className="size-5 text-primary" /> Journal d'audit récent
        </h2>
        {(data?.audit ?? []).length === 0 ? (
          <Empty>Aucune action enregistrée.</Empty>
        ) : (
          <div className="divide-y overflow-hidden rounded-2xl border bg-card">
            {(data?.audit ?? []).map((entry) => {
              const actor = entry.qui ? profileMap.get(entry.qui) : undefined;
              return (
                <div key={entry.id} className="px-4 py-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold capitalize">
                      {entry.action} · {entry.table_name}
                    </span>
                    <span className="text-muted-foreground">{formatDate(entry.date)}</span>
                  </div>
                  <div className="mt-0.5 text-muted-foreground">
                    Par {actor?.nom_complet || actor?.email || "Système"}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Créer un compte</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleInvite} className="space-y-4">
            <Field label="Nom complet">
              <Input
                required
                className="h-12"
                value={form.nom_complet}
                onChange={(e) => setForm((f) => ({ ...f, nom_complet: e.target.value }))}
                placeholder="Ex : Marie Claire"
              />
            </Field>
            <Field label="Email">
              <Input
                required
                type="email"
                className="h-12"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="marie@exemple.com"
              />
            </Field>
            <Field label="Rôle">
              <Select
                value={form.role}
                onValueChange={(v) => setForm((f) => ({ ...f, role: v as AppRole }))}
              >
                <SelectTrigger className="h-12">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="boss">Boss (accès complet + vérification)</SelectItem>
                  <SelectItem value="secretaire">
                    Secrétaire (ventes, étudiants, paiements)
                  </SelectItem>
                  <SelectItem value="moderateur">
                    Modérateur (promos et étudiants sans finances)
                  </SelectItem>
                  <SelectItem value="eleve">Élève (espace personnel uniquement)</SelectItem>
                </SelectContent>
              </Select>
            </Field>

            {form.role === "eleve" && unlinkedStudents.length > 0 && (
              <Field label="Lier à une fiche étudiant (optionnel)">
                <Select
                  value={form.student_id || "__none__"}
                  onValueChange={(v) =>
                    setForm((f) => ({ ...f, student_id: v === "__none__" ? "" : v }))
                  }
                >
                  <SelectTrigger className="h-12">
                    <SelectValue placeholder="Aucun lien" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Aucun lien pour l'instant</SelectItem>
                    {unlinkedStudents.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.nom_complet} ({s.email || "sans email"})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}

            <Button type="submit" className="h-12 w-full" disabled={creating}>
              {creating ? "Création…" : "Créer le compte"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
