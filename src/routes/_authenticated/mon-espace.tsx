import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { CheckCircle2, FileImage, Share2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Empty, PageHeader, Pill, StatCard } from "@/components/nota/ui";
import { ProofPreviewDialog } from "@/components/nota/ProofPreviewDialog";
import { Button } from "@/components/ui/button";
import {
  enrollmentLabels,
  formatDate,
  formatXAF,
  membershipLabels,
  membershipStatus,
  modeLabels,
  todayISO,
} from "@/lib/format";
import { generateAndShareReceipt, receiptDataFromPayment } from "@/lib/payments";

export const Route = createFileRoute("/_authenticated/mon-espace")({
  head: () => ({
    meta: [
      { title: "Mon espace — Nota Coachings" },
      { name: "description", content: "Vos inscriptions, soldes et reçus de paiement." },
    ],
  }),
  component: StudentSpacePage,
});

function StudentSpacePage() {
  const { session } = Route.useRouteContext();
  const [proofPath, setProofPath] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["mon_espace", session.userId],
    queryFn: async () => {
      const [stuRes, enrRes, proRes, memRes, payRes, setRes] = await Promise.all([
        supabase.from("students").select("*").eq("user_id", session.userId),
        supabase.from("enrollment_balances").select("*").order("created_at", { ascending: false }),
        supabase.from("promos").select("id, nom, date_debut"),
        supabase.from("memberships").select("*").order("date_fin", { ascending: false }),
        supabase
          .from("payments")
          .select("*")
          .order("date_paiement", { ascending: false })
          .order("created_at", { ascending: false }),
        supabase.from("settings").select("*").eq("id", 1).maybeSingle(),
      ]);
      if (stuRes.error) throw stuRes.error;
      if (enrRes.error) throw enrRes.error;
      if (proRes.error) throw proRes.error;
      if (memRes.error) throw memRes.error;
      if (payRes.error) throw payRes.error;
      if (setRes.error) throw setRes.error;

      return {
        students: stuRes.data ?? [],
        enrollments: enrRes.data ?? [],
        promos: proRes.data ?? [],
        memberships: memRes.data ?? [],
        payments: payRes.data ?? [],
        settings: setRes.data ?? { id: 1, prix_renouvellement: 25000, duree_grace_jours: 7 },
      };
    },
  });

  const promoMap = useMemo(
    () => new Map((data?.promos ?? []).map((p) => [p.id, p])),
    [data?.promos],
  );

  if (isLoading) {
    return (
      <>
        <PageHeader title="Mon espace" />
        <p className="text-sm text-muted-foreground">Chargement…</p>
      </>
    );
  }

  const student = data?.students[0];
  if (!student) {
    return (
      <>
        <PageHeader title="Mon espace" subtitle={session.email} />
        <Empty>
          Aucun dossier étudiant n'est encore lié à votre compte ({session.email}). Contactez le
          secrétariat Nota Coachings.
        </Empty>
      </>
    );
  }

  const enrollments = data.enrollments;
  const memberships = data.memberships;
  const payments = data.payments;
  const totalPaye = enrollments.reduce((s, e) => s + (e.total_paye ?? 0), 0);
  const totalReste = enrollments.reduce((s, e) => s + (e.reste ?? 0), 0);
  const today = todayISO();
  const graceDays = data.settings.duree_grace_jours;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Bonjour, ${student.nom_complet}`}
        subtitle={`${student.telephone || "—"} · ${student.email || session.email}`}
      />

      <div className="grid grid-cols-2 gap-3">
        <StatCard label="Total payé (promos)" value={formatXAF(totalPaye)} tone="primary" />
        <StatCard
          label="Reste à payer"
          value={formatXAF(totalReste)}
          tone={totalReste > 0 ? "warning" : "default"}
        />
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Mes programmes</h2>
        {enrollments.length === 0 ? (
          <Empty>Aucune inscription enregistrée.</Empty>
        ) : (
          enrollments.map((enr) => {
            const promo = enr.promo_id ? promoMap.get(enr.promo_id) : undefined;
            return (
              <div key={enr.enrollment_id} className="space-y-3 rounded-2xl border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{promo?.nom ?? "Programme"}</div>
                    <div className="text-xs text-muted-foreground">
                      Début {formatDate(promo?.date_debut)} · Limite paiement{" "}
                      {formatDate(enr.date_limite_paiement)}
                    </div>
                  </div>
                  <Pill kind={enr.statut ?? "reservee"}>
                    {enrollmentLabels[enr.statut ?? "reservee"] ?? enr.statut}
                  </Pill>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-xl bg-muted/50 p-3 text-xs">
                  <div>
                    <div className="text-muted-foreground">Prix convenu</div>
                    <div className="font-semibold">{formatXAF(enr.prix_convenu)}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Payé</div>
                    <div className="font-semibold text-primary">{formatXAF(enr.total_paye)}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Reste dû</div>
                    <div className="font-bold">{formatXAF(enr.reste)}</div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Mon abonnement</h2>
        {memberships.length === 0 ? (
          <Empty>Aucun abonnement actif.</Empty>
        ) : (
          memberships.map((m) => {
            const status = membershipStatus(m.date_fin, today, graceDays);
            return (
              <div
                key={m.id}
                className="flex items-center justify-between rounded-2xl border bg-card p-4"
              >
                <div>
                  <div className="font-semibold">
                    {m.origine === "livre" ? "Abonnement Livre" : "Abonnement Programme"}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Du {formatDate(m.date_debut)} au{" "}
                    <b className="text-foreground">{formatDate(m.date_fin)}</b>
                  </div>
                </div>
                <Pill kind={status}>{membershipLabels[status]}</Pill>
              </div>
            );
          })
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Mes paiements et reçus</h2>
        {payments.length === 0 ? (
          <Empty>Aucun paiement enregistré.</Empty>
        ) : (
          payments.map((p) => {
            const enr = p.enrollment_id
              ? enrollments.find((e) => e.enrollment_id === p.enrollment_id)
              : undefined;
            const promo = enr?.promo_id ? promoMap.get(enr.promo_id) : undefined;
            const objet =
              p.kind === "enrollment"
                ? (promo?.nom ?? "Inscription programme")
                : "Renouvellement abonnement (1 an)";
            const isCancelled = p.statut === "annule";

            return (
              <div
                key={p.id}
                className={`space-y-3 rounded-2xl border bg-card p-4 ${isCancelled ? "opacity-75" : ""}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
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
                    <div className={`mt-1 text-lg font-bold ${isCancelled ? "line-through" : ""}`}>
                      {formatXAF(p.montant)}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {objet} · {formatDate(p.date_paiement)} · {modeLabels[p.mode] ?? p.mode}
                    </div>
                  </div>
                </div>

                {isCancelled && p.motif_annulation && (
                  <div className="rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    Motif : {p.motif_annulation}
                  </div>
                )}

                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-10 flex-1"
                    onClick={() =>
                      generateAndShareReceipt(
                        receiptDataFromPayment(p, {
                          nom: student.nom_complet,
                          objet,
                          reste: p.kind === "enrollment" ? (enr?.reste ?? null) : null,
                          annule: isCancelled,
                          periodePromotionnelle:
                            p.kind === "enrollment" && enr?.type_tarif === "promo",
                          nomPromo:
                            p.kind === "enrollment" ? (enr?.nom_promo_appliquee ?? null) : null,
                        }),
                      )
                    }
                  >
                    <Share2 className="size-4" /> Télécharger / Partager reçu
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
                </div>
              </div>
            );
          })
        )}
      </section>

      <ProofPreviewDialog preuvePath={proofPath} onClose={() => setProofPath(null)} />
    </div>
  );
}
