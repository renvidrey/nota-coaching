import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Search, ChevronRight, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, Empty, Field } from "@/components/nota/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { normalizePhone } from "@/lib/format";
import { can } from "@/lib/session";

export const Route = createFileRoute("/_authenticated/etudiants/")({
  head: () => ({ meta: [{ title: "Étudiants — Nota Coachings" }, { name: "description", content: "Liste des étudiants." }] }),
  component: Students,
});

function Students() {
  const { session } = Route.useRouteContext();
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ nom_complet: "", email: "", telephone: "" });
  const [dupWarning, setDupWarning] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { data: students = [], isLoading } = useQuery({
    queryKey: ["students"],
    queryFn: async () => {
      const { data, error } = await supabase.from("students").select("id, nom_complet, email, telephone").order("nom_complet");
      if (error) throw error;
      return data;
    },
  });
  const needle = q.trim().toLowerCase();
  const list = needle ? students.filter((s) => [s.nom_complet, s.email, s.telephone].some((v) => (v ?? "").toLowerCase().includes(needle))) : students;

  async function save(e: React.FormEvent, force = false) {
    e.preventDefault();
    const email = f.email.trim().toLowerCase();
    const tel = normalizePhone(f.telephone);
    if (!force) {
      const dup = students.find((s) => (email && (s.email ?? "").toLowerCase() === email) || (tel && normalizePhone(s.telephone) === tel));
      if (dup) { setDupWarning(`${dup.nom_complet} utilise déjà cet email ou ce téléphone.`); return; }
    }
    setSaving(true);
    const { data, error } = await supabase.from("students").insert({ nom_complet: f.nom_complet.trim(), email: email || null, telephone: f.telephone.trim() || null }).select("id").single();
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Étudiant ajouté");
    setOpen(false); setF({ nom_complet: "", email: "", telephone: "" }); setDupWarning(null);
    qc.invalidateQueries({ queryKey: ["students"] });
    void data;
  }

  return (
    <>
      <PageHeader title="Étudiants" subtitle={`${students.length} au total`}
        action={can.finance(session.roles) ? (
          <>
            <Button asChild variant="outline" size="icon" className="size-11" aria-label="Importer"><Link to="/import"><Upload /></Link></Button>
            <Button onClick={() => setOpen(true)} className="h-11"><Plus /> Ajouter</Button>
          </>
        ) : null} />
      <div className="relative mb-4">
        <Search className="absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input className="h-12 pl-11 text-base" placeholder="Nom, email ou téléphone" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {isLoading ? <p className="text-sm text-muted-foreground">Chargement…</p> : list.length === 0 ? <Empty>Aucun étudiant trouvé.</Empty> : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
          {list.map((s) => (
            <li key={s.id}>
              <Link to="/etudiants/$id" params={{ id: s.id }} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-4 py-3.5 active:bg-muted">
                <div className="min-w-0">
                  <div className="truncate font-medium">{s.nom_complet}</div>
                  <div className="truncate text-xs text-muted-foreground">{s.telephone || "—"} · {s.email || "—"}</div>
                </div>
                <ChevronRight className="size-5 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={open} onOpenChange={(o) => { setOpen(o); setDupWarning(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nouvel étudiant</DialogTitle></DialogHeader>
          <form onSubmit={(e) => save(e)} className="space-y-4">
            <Field label="Nom complet" hint="Tel que sur la pièce d'identité. Aucune copie de la pièce n'est conservée.">
              <Input required className="h-12" value={f.nom_complet} onChange={(e) => setF({ ...f, nom_complet: e.target.value })} />
            </Field>
            <Field label="Email"><Input type="email" className="h-12" value={f.email} onChange={(e) => { setF({ ...f, email: e.target.value }); setDupWarning(null); }} /></Field>
            <Field label="Téléphone"><Input type="tel" inputMode="tel" className="h-12" value={f.telephone} onChange={(e) => { setF({ ...f, telephone: e.target.value }); setDupWarning(null); }} /></Field>
            {dupWarning && (
              <div className="rounded-xl bg-warning/20 p-3 text-sm text-warning-foreground">
                ⚠️ {dupWarning}
                <Button type="button" variant="link" className="h-auto p-0 pl-1 text-warning-foreground underline" onClick={(e) => save(e, true)}>Ajouter quand même</Button>
              </div>
            )}
            <Button type="submit" className="h-12 w-full" disabled={saving}>Ajouter</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
