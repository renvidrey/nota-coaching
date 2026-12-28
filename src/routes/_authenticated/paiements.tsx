import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Ban, CheckCheck, CheckCircle2, FileImage, Plus, Search, Share2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Empty, PageHeader, Pill, StatCard } from "@/components/nota/ui";
import { PaymentModal } from "@/components/nota/PaymentModal";
import { ProofPreviewDialog } from "@/components/nota/ProofPreviewDialog";
import {
  CancelPaymentDialog,
  type CancelPaymentTarget,
} from "@/components/nota/CancelPaymentDialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { formatDate, formatXAF, modeLabels } from "@/lib/format";
import {
  formatPaymentError,
  generateAndShareReceipt,
  receiptDataFromPayment,
} from "@/lib/payments";
import { can } from "@/lib/session";

export const Route = createFileRoute("/_authenticated/paiements")({
  head: () => ({
    meta: [
      { title: "Paiements — Nota Coachings" },
      { name: "description", content: "Enregistrement, reçus et vérification des paiements." },
    ],
  }),
  component: PaymentsPage,
});

type FilterTab = "tous" | "a_verifier" | "verifies" | "annules";

function PaymentsPage() {
  const { session } = Route.useRouteContext();
  const qc = useQueryClient();
  const isFinance = can.finance(session.roles);
  const isBoss = can.boss(session.roles);

  const [q, setQ] = useState("");
  const [tab, setTab] = useState<FilterTab>("tous");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchSaving, setBatchSaving] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [proofPath, setProofPath] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<CancelPaymentTarget | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["payments"],
    enabled: isFinance,
    queryFn: async () => {
      const [payRes, balRes, memRes, stuRes, proRes] = await Promise.all([
        supabase
          .from("payments")
          .select("*")
          .order("date_paiement", { ascending: false })
          .order("created_at", { ascending: false }),
        supabase
          .from("enrollment_balances")
          .select("enrollment_id, student_id, promo_id, reste, type_tarif, nom_promo_appliquee"),
        supabase.from("memberships").select("id, student_id, origine"),
        supabase.from("students").select("id, nom_complet"),
        supabase.from("promos").select("id, nom"),
      ]);
      if (payRes.error) throw payRes.error;
      if (balRes.error) throw balRes.error;
      if (memRes.error) throw memRes.error;
      if (stuRes.error) throw stuRes.error;
      if (proRes.error) throw proRes.error;
      return {
        payments: payRes.data ?? [],
        balances: balRes.data ?? [],
        memberships: memRes.data ?? [],
        students: stuRes.data ?? [],
        promos: proRes.data ?? [],
      };
    },
  });

  const enriched = useMemo(() => {
    if (!data) return [];
    const stuMap = new Map(data.students.map((s) => [s.id, s.nom_complet]));
    const proMap = new Map(data.promos.map((p) => [p.id, p.nom]));
    const balMap = new Map(
      data.balances.filter((b) => b.enrollment_id).map((b) => [b.enrollment_id!, b]),
    );
    const memMap = new Map(data.memberships.map((m) => [m.id, m]));

    return data.payments.map((p) => {
      const bal = p.enrollment_id ? balMap.get(p.enrollment_id) : undefined;
      const mem = p.membership_id ? memMap.get(p.membership_id) : undefined;
      const studentId = bal?.student_id ?? mem?.student_id ?? null;
      const studentName = (studentId ? stuMap.get(studentId) : undefined) ?? "Étudiant";
      const promoName = bal?.promo_id ? proMap.get(bal.promo_id) : undefined;
      const objet =
        p.kind === "enrollment"
          ? (promoName ?? "Inscription programme")
          : `Renouvellement (${mem?.origine === "livre" ? "Livre" : "Programme"})`;

      return {
        ...p,
        studentId,
        studentName,
        objet,
        reste: p.kind === "enrollment" ? (bal?.reste ?? null) : null,
        periodePromotionnelle: p.kind === "enrollment" && bal?.type_tarif === "promo",
        nomPromo: p.kind === "enrollment" ? (bal?.nom_promo_appliquee ?? null) : null,
      };
    });
  }, [data]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return enriched.filter((p) => {
      if (tab === "a_verifier" && (p.statut !== "valide" || p.verifie)) return false;
      if (tab === "verifies" && (p.statut !== "valide" || !p.verifie)) return false;
      if (tab === "annules" && p.statut !== "annule") return false;
      if (!needle) return true;
      return [p.studentName, p.numero_recu, p.reference_transaction, p.objet].some((v) =>
        (v ?? "").toLowerCase().includes(needle),
      );
    });
  }, [enriched, q, tab]);

  if (!isFinance) {
    return (
      <>
        <PageHeader title="Paiements" />
        <Empty>Cet écran est réservé à la direction et au secrétariat.</Empty>
      </>
    );
  }

  const validPayments = enriched.filter((p) => p.statut === "valide");
  const totalValide = validPayments.reduce((s, p) => s + p.montant, 0);
  const aVerifierCount = validPayments.filter((p) => !p.verifie).length;
  const selectableVisibleIds = filtered
    .filter((p) => p.statut === "valide" && !p.verifie)
    .map((p) => p.id);

  async function toggleOne(id: string, nextValue: boolean) {
    const { error } = await supabase.from("payments").update({ verifie: nextValue }).eq("id", id);
    if (error) {
      toast.error(formatPaymentError(error.message));
      return;
    }
    setSelectedIds((prev) => prev.filter((x) => x !== id));
    toast.success(nextValue ? "Paiement vérifié" : "Vérification retirée");
    qc.invalidateQueries({ queryKey: ["payments"] });
  }

  async function verifyBatch() {
    if (selectedIds.length === 0) return;
    setBatchSaving(true);
    const { error } = await supabase
      .from("payments")
      .update({ verifie: true })
      .in("id", selectedIds);
    setBatchSaving(false);
    if (error) {
      toast.error(formatPaymentError(error.message));
      return;
    }
    toast.success(`${selectedIds.length} paiement(s) vérifié(s)`);
    setSelectedIds([]);
    qc.invalidateQueries({ queryKey: ["payments"] });
  }

  function toggleSelect(id: string, checked: boolean) {
    setSelectedIds((prev) =>
      checked ? [...new Set([...prev, id])] : prev.filter((x) => x !== id),
    );
  }

  function toggleSelectAllVisible() {
    const allSelected =
      selectableVisibleIds.length > 0 &&
      selectableVisibleIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !selectableVisibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => [...new Set([...prev, ...selectableVisibleIds])]);
    }
  }

  const tabs: { key: FilterTab; label: string }[] = [
    { key: "tous", label: "Tous" },
    { key: "a_verifier", label: `À vérifier (${aVerifierCount})` },
    { key: "verifies", label: "Vérifiés" },
    { key: "annules", label: "Annulés" },
  ];

  return (
    <>
      <PageHeader
        title="Paiements"
        subtitle={`${validPayments.length} valides · reçus et vérifications`}
        action={
          <Button className="h-11" onClick={() => setPayOpen(true)}>
            <Plus /> Encaisser
          </Button>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3">
        <StatCard label="Total encaissé" value={formatXAF(totalValide)} tone="primary" />
        <StatCard
          label="À vérifier"
          value={aVerifierCount}
          tone={aVerifierCount > 0 ? "warning" : "default"}
        />
      </div>

      <div className="relative mb-3">
        <Search className="absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="h-12 pl-11 text-base"
          placeholder="Étudiant, n° reçu (NC-…)"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === t.key
                ? "bg-primary text-primary-foreground"
                : "border bg-card text-muted-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isBoss && selectableVisibleIds.length > 0 && (
        <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl border bg-accent/50 p-3">
          <button
            type="button"
            onClick={toggleSelectAllVisible}
            className="text-xs font-semibold text-accent-foreground underline-offset-2 hover:underline"
          >
            {selectableVisibleIds.every((id) => selectedIds.includes(id))
              ? "Tout désélectionner"
              : `Sélectionner tout (${selectableVisibleIds.length})`}
          </button>
          <Button
            size="sm"
            className="h-9"
            disabled={selectedIds.length === 0 || batchSaving}
            onClick={verifyBatch}
          >
            <CheckCheck className="size-4" />
            {batchSaving ? "Validation…" : `Marquer vérifiés (${selectedIds.length})`}
          </Button>
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      ) : filtered.length === 0 ? (
        <Empty>Aucun paiement ne correspond à ce filtre.</Empty>
      ) : (
        <div className="space-y-3">
          {filtered.map((p) => {
            const isCancelled = p.statut === "annule";
            const isSelected = selectedIds.includes(p.id);
            return (
              <div
                key={p.id}
                className={`space-y-3 rounded-2xl border bg-card p-4 ${isCancelled ? "opacity-75" : ""}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2.5">
                    {isBoss && !isCancelled && !p.verifie && (
                      <Checkbox
                        aria-label={`Sélectionner ${p.numero_recu ?? "paiement"}`}
                        className="mt-1 size-5"
                        checked={isSelected}
                        onCheckedChange={(c) => toggleSelect(p.id, c === true)}
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-primary">
                          {p.numero_recu ?? "—"}
                        </span>
                        <Pill kind={p.statut}>{isCancelled ? "Annulé" : "Valide"}</Pill>
                        {p.verifie && (
                          <Pill kind="actif">
                            <CheckCircle2 className="mr-1 size-3" /> Vérifié
                          </Pill>
                        )}
                      </div>
                      <div className="mt-1 truncate font-semibold">
                        {p.studentId ? (
                          <Link
                            to="/etudiants/$id"
                            params={{ id: p.studentId }}
                            className="hover:underline"
                          >
                            {p.studentName}
                          </Link>
                        ) : (
                          p.studentName
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {p.objet} · {formatDate(p.date_paiement)} · {modeLabels[p.mode] ?? p.mode}
                        {p.reference_transaction ? ` · Réf ${p.reference_transaction}` : ""}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className={`text-base font-bold ${isCancelled ? "line-through" : ""}`}>
                      {formatXAF(p.montant)}
                    </div>
                    {isBoss && !isCancelled && (
                      <label className="mt-1 inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
                        <Checkbox
                          checked={p.verifie}
                          onCheckedChange={(checked) => toggleOne(p.id, checked === true)}
                        />
                        Vérifié
                      </label>
                    )}
                  </div>
                </div>

                {isCancelled && p.motif_annulation && (
                  <div className="rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    Motif d'annulation : {p.motif_annulation}
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-10 flex-1"
                    onClick={() =>
                      generateAndShareReceipt(
                        receiptDataFromPayment(p, {
                          nom: p.studentName,
                          objet: p.objet,
                          reste: p.reste,
                          annule: isCancelled,
                          periodePromotionnelle: p.periodePromotionnelle,
                          nomPromo: p.nomPromo,
                        }),
                      )
                    }
                  >
                    <Share2 className="size-4" /> Reçu / WhatsApp
                  </Button>
                  {p.preuve_path && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-10"
                      onClick={() => setProofPath(p.preuve_path)}
                    >
                      <FileImage className="size-4" /> Preuve
                    </Button>
                  )}
                  {!isCancelled && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-10 text-destructive hover:bg-destructive/10 hover:text-destructive"
                      onClick={() =>
                        setCancelTarget({
                          id: p.id,
                          numero_recu: p.numero_recu,
                          montant: p.montant,
                          nom: p.studentName,
                        })
                      }
                    >
                      <Ban className="size-4" /> Annuler
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <PaymentModal open={payOpen} onOpenChange={setPayOpen} />
      <ProofPreviewDialog preuvePath={proofPath} onClose={() => setProofPath(null)} />
      <CancelPaymentDialog target={cancelTarget} onClose={() => setCancelTarget(null)} />
    </>
  );
}
