import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Pencil } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, Empty, Field } from "@/components/nota/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatXAF, formatDate } from "@/lib/format";
import { can } from "@/lib/session";

export const Route = createFileRoute("/_authenticated/promos")({
  head: () => ({ meta: [{ title: "Promos — Nota Coachings" }, { name: "description", content: "Gestion des promos." }] }),
  component: Promos,
});

type PromoForm = { id?: string; nom: string; date_debut: string; capacite: string; prix_normal: string; prix_promo: string; nom_promo: string };
const empty: PromoForm = { nom: "", date_debut: "", capacite: "", prix_normal: "", prix_promo: "", nom_promo: "" };

function Promos() {
  const { session } = Route.useRouteContext();
  const qc = useQueryClient();
  const [form, setForm] = useState<PromoForm | null>(null);
  const [saving, setSaving] = useState(false);
  const { data: promos = [], isLoading } = useQuery({
    queryKey: ["promo_stats"],
    queryFn: async () => {
      const { data, error } = await supabase.from("promo_stats").select("*").order("date_debut", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    const toInt = (s: string) => (s.trim() === "" ? null : Math.round(Number(s.replace(/\s/g, ""))));
    const row = {
      nom: form.nom.trim(), date_debut: form.date_debut, capacite: toInt(form.capacite) ?? 0,
      prix_normal: toInt(form.prix_normal) ?? 0, prix_promo: toInt(form.prix_promo), nom_promo: form.nom_promo.trim() || null,
    };
    if (row.prix_promo !== null && !row.nom_promo) { toast.error("Donnez un nom à la promotion."); return; }
    setSaving(true);
    const { error } = form.id ? await supabase.from("promos").update(row).eq("id", form.id) : await supabase.from("promos").insert(row);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success(form.id ? "Promo modifiée" : "Promo créée");
    setForm(null);
    qc.invalidateQueries({ queryKey: ["promo_stats"] });
  }

  const set = (k: keyof PromoForm) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => (f ? { ...f, [k]: e.target.value } : f));

  return (
    <>
      <PageHeader title="Promos" subtitle="Places, prix et dates de début."
        action={can.finance(session.roles) ? <Button onClick={() => setForm(empty)} className="h-11"><Plus /> Nouvelle</Button> : null} />
      {isLoading ? <p className="text-sm text-muted-foreground">Chargement…</p> : promos.length === 0 ? <Empty>Aucune promo pour le moment.</Empty> : (
        <div className="space-y-3">
          {promos.map((p) => {
            const pct = p.capacite ? Math.min(100, Math.round((((p.soldees ?? 0) + (p.reservees ?? 0)) / p.capacite) * 100)) : 0;
            return (
              <div key={p.promo_id} className="rounded-2xl border bg-card p-4">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-lg font-semibold">{p.nom}</div>
                    <div className="text-sm text-muted-foreground">Début {formatDate(p.date_debut)} · {p.capacite} places</div>
                  </div>
                  {can.finance(session.roles) && (
                    <Button variant="ghost" size="icon" aria-label="Modifier" onClick={() => setForm({
                      id: p.promo_id!, nom: p.nom ?? "", date_debut: p.date_debut ?? "", capacite: String(p.capacite ?? ""),
                      prix_normal: String(p.prix_normal ?? ""), prix_promo: p.prix_promo == null ? "" : String(p.prix_promo), nom_promo: p.nom_promo ?? "",
                    })}><Pencil /></Button>
                  )}
                </div>
                <div className="mt-3 text-sm">
                  {formatXAF(p.prix_normal)}{p.prix_promo != null && <span className="ml-2 text-primary">· {p.nom_promo} : {formatXAF(p.prix_promo)}</span>}
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${pct}%` }} /></div>
                <div className="mt-2 flex gap-4 text-xs text-muted-foreground">
                  <span><b className="text-foreground">{p.soldees}</b> soldées</span>
                  <span><b className="text-foreground">{p.reservees}</b> réservées</span>
                  <span><b className="text-foreground">{p.restantes}</b> restantes</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{form?.id ? "Modifier la promo" : "Nouvelle promo"}</DialogTitle></DialogHeader>
          {form && (
            <form onSubmit={save} className="space-y-4">
              <Field label="Nom"><Input required className="h-12" value={form.nom} onChange={set("nom")} placeholder="Promo Janvier 2027" /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Date de début"><Input required type="date" className="h-12" value={form.date_debut} onChange={set("date_debut")} /></Field>
                <Field label="Places"><Input required type="number" min={1} inputMode="numeric" className="h-12" value={form.capacite} onChange={set("capacite")} /></Field>
              </div>
              <Field label="Prix normal (XAF)"><Input required type="number" min={0} step={1} inputMode="numeric" className="h-12" value={form.prix_normal} onChange={set("prix_normal")} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Prix promo (option)"><Input type="number" min={0} step={1} inputMode="numeric" className="h-12" value={form.prix_promo} onChange={set("prix_promo")} /></Field>
                <Field label="Nom de la promotion"><Input className="h-12" value={form.nom_promo} onChange={set("nom_promo")} placeholder="Early bird" /></Field>
              </div>
              <p className="text-xs text-muted-foreground">Les prix déjà convenus avec les inscrits ne changent pas.</p>
              <Button type="submit" className="h-12 w-full" disabled={saving}>{saving ? "Enregistrement…" : "Enregistrer"}</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
