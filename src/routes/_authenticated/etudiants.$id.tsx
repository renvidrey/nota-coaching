import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  FileImage,
  GraduationCap,
  Plus,
  RefreshCw,
  Share2,
  UserCheck,
  UserPlus,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Empty, Field, PageHeader, Pill, StatCard } from "@/components/nota/ui";
import { PaymentModal } from "@/components/nota/PaymentModal";
import { ProofPreviewDialog } from "@/components/nota/ProofPreviewDialog";
import {
  CancelPaymentDialog,
  type CancelPaymentTarget,
} from "@/components/nota/CancelPaymentDialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { createAccount } from "@/lib/accounts.functions";
import {
  addDaysISO,
  enrollmentLabels,
  formatDate,
  formatXAF,
  membershipLabels,
  membershipStatus,
  modeLabels,
  todayISO,
} from "@/lib/format";
import {
  formatPaymentError,
  generateAndShareReceipt,
  receiptDataFromPayment,
} from "@/lib/payments";
import { can } from "@/lib/session";

export const Route = createFileRoute("/_authenticated/etudiants/$id")({
  head: () => ({
    meta: [
      { title: "Fiche étudiant — Nota Coachings" },
      { name: "description", content: "Identité, inscriptions et paiements de l'étudiant." },
    ],
  }),
  component: StudentDetailPage,
});

function StudentDetailPage() {
  const { id } = Route.useParams();
  const { session } = Route.useRouteContext();
  const qc = useQueryClient();
  const isFinance = can.finance(session.roles);
  const isBoss = can.boss(session.roles);

  const [identityForm, setIdentityForm] = useState({ nom_complet: "", email: "", telephone: "" });
  const [savingIdentity, setSavingIdentity] = useState(false);
  const [creatingAccount, setCreatingAccount] = useState(false);

  const [enrollOpen, setEnrollOpen] = useState(false);
  const [selectedPromoId, setSelectedPromoId] = useState("");
  const [tarifType, setTarifType] = useState<"normal" | "promo">("normal");
  const [dateLimite, setDateLimite] = useState(addDaysISO(todayISO(), 30));
  const [savingEnroll, setSavingEnroll] = useState(false);

  const [memOpen, setMemOpen] = useState(false);
  const [memOrigin, setMemOrigin] = useState<"programme" | "livre">("programme");
  const [memDateDebut, setMemDateDebut] = useState(todayISO());
  const [savingMem, setSavingMem] = useState(false);

  const [payModal, setPayModal] = useState<{
    open: boolean;
    kind: "enrollment" | "membership";
    enrollmentId?: string | undefined;
    membershipId?: string | undefined;
  }>({ open: false, kind: "enrollment" });
  const [proofPath, setProofPath] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<CancelPaymentTarget | null>(null);

  const { data: student, isLoading } = useQuery({
    queryKey: ["student_detail", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("students")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (!student) return;
    setIdentityForm({
      nom_complet: student.nom_complet,
      email: student.email ?? "",
      telephone: student.telephone ?? "",
    });
  }, [student]);

  const { data: promoStats = [] } = useQuery({
    queryKey: ["promo_stats"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("promo_stats")
        .select("*")
        .order("date_debut", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: enrollments = [] } = useQuery({
    queryKey: ["student_detail", id, "enrollments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enrollment_balances")
        .select("*")
        .eq("student_id", id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: memberships = [] } = useQuery({
    queryKey: ["student_detail", id, "memberships"],
    enabled: isFinance,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("memberships")
        .select("*")
        .eq("student_id", id)
        .order("date_fin", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: settings } = useQuery({
    queryKey: ["settings"],
    enabled: isFinance,
    queryFn: async () => {
      const { data, error } = await supabase.from("settings").select("*").eq("id", 1).maybeSingle();
      if (error) throw error;
      return data ?? { id: 1, prix_renouvellement: 25000, duree_grace_jours: 7 };
    },
  });

  const enrollmentIds = useMemo(
    () => enrollments.map((e) => e.enrollment_id).filter((v): v is string => !!v),
    [enrollments],
  );
  const membershipIds = useMemo(() => memberships.map((m) => m.id), [memberships]);

  const { data: payments = [] } = useQuery({
    queryKey: ["student_detail", id, "payments", enrollmentIds, membershipIds],
    enabled: isFinance && (enrollmentIds.length > 0 || membershipIds.length > 0),
    queryFn: async () => {
      const filters: string[] = [];
      if (enrollmentIds.length > 0) filters.push(`enrollment_id.in.(${enrollmentIds.join(",")})`);
      if (membershipIds.length > 0) filters.push(`membership_id.in.(${membershipIds.join(",")})`);
      if (filters.length === 0) return [];
      const { data, error } = await supabase
        .from("payments")
        .select("*")
        .or(filters.join(","))
        .order("date_paiement", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const promoMap = useMemo(
    () => new Map(promoStats.filter((p) => p.promo_id).map((p) => [p.promo_id!, p])),
    [promoStats],
  );

  const enrolledPromoIds = useMemo(
    () => new Set(enrollments.map((e) => e.promo_id).filter((v): v is string => !!v)),
    [enrollments],
  );

  const availablePromos = useMemo(
    () =>
      promoStats.filter(
        (p) => p.promo_id && (p.restantes ?? 0) > 0 && !enrolledPromoIds.has(p.promo_id),
      ),
    [promoStats, enrolledPromoIds],
  );

  const selectedPromo = useMemo(
    () => availablePromos.find((p) => p.promo_id === selectedPromoId),
    [availablePromos, selectedPromoId],
  );

  function openEnrollModal() {
    const first = availablePromos[0];
    setSelectedPromoId(first?.promo_id ?? "");
    setTarifType("normal");
    setDateLimite(addDaysISO(todayISO(), 30));
    setEnrollOpen(true);
  }

  useEffect(() => {
    if (selectedPromo && selectedPromo.prix_promo == null && tarifType === "promo") {
      setTarifType("normal");
    }
  }, [selectedPromo, tarifType]);

  async function saveIdentity(e: React.FormEvent) {
    e.preventDefault();
    if (!isFinance || !student) return;
    setSavingIdentity(true);
    const { error } = await supabase
      .from("students")
      .update({
        nom_complet: identityForm.nom_complet.trim(),
        email: identityForm.email.trim().toLowerCase() || null,
        telephone: identityForm.telephone.trim() || null,
      })
      .eq("id", student.id);
    setSavingIdentity(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Identité mise à jour");
    qc.invalidateQueries({ queryKey: ["student_detail", id] });
    qc.invalidateQueries({ queryKey: ["students"] });
  }

  async function handleCreateStudentAccount() {
    if (!student) return;
    const email = (identityForm.email || student.email || "").trim().toLowerCase();
    if (!email) {
      toast.error("Renseignez et enregistrez d'abord l'email de l'étudiant.");
      return;
    }
    setCreatingAccount(true);
    try {
      const res = await createAccount({
        data: {
          email,
          nom_complet: student.nom_complet,
          role: "eleve",
          student_id: student.id,
        },
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Accès élève créé. Il peut se connecter par lien magique.");
      qc.invalidateQueries({ queryKey: ["student_detail", id] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de la création du compte.");
    } finally {
      setCreatingAccount(false);
    }
  }

  async function submitEnrollment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPromoId) {
      toast.error("Choisissez une promo.");
      return;
    }
    setSavingEnroll(true);
    const { error } = await supabase.from("enrollments").insert({
      student_id: id,
      promo_id: selectedPromoId,
      type_tarif: tarifType,
      date_limite_paiement: dateLimite,
    });
    setSavingEnroll(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Inscription enregistrée");
    setEnrollOpen(false);
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["student_detail", id] }),
      qc.invalidateQueries({ queryKey: ["promo_stats"] }),
    ]);
  }

  async function submitMembership(e: React.FormEvent) {
    e.preventDefault();
    setSavingMem(true);
    const { error } = await supabase.from("memberships").insert({
      student_id: id,
      origine: memOrigin,
      date_debut: memDateDebut,
    });
    setSavingMem(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Abonnement créé (1 an)");
    setMemOpen(false);
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["student_detail", id] }),
      qc.invalidateQueries({ queryKey: ["memberships"] }),
    ]);
  }

  async function toggleVerify(paymentId: string, nextValue: boolean) {
    const { error } = await supabase
      .from("payments")
      .update({ verifie: nextValue })
      .eq("id", paymentId);
    if (error) {
      toast.error(formatPaymentError(error.message));
      return;
    }
    toast.success(nextValue ? "Paiement marqué vérifié" : "Vérification retirée");
    qc.invalidateQueries({ queryKey: ["student_detail", id, "payments"] });
    qc.invalidateQueries({ queryKey: ["payments"] });
  }

  if (isLoading) {
    return (
      <>
        <PageHeader title="Fiche étudiant" />
        <p className="text-sm text-muted-foreground">Chargement…</p>
      </>
    );
  }

  if (!student) {
    return (
      <>
        <PageHeader title="Étudiant introuvable" />
        <Empty>
          Cet étudiant n'existe pas ou vous n'y avez pas accès.{" "}
          <Link to="/etudiants" className="font-semibold text-primary">
            Retour à la liste
          </Link>
        </Empty>
      </>
    );
  }

  const totalPaye = enrollments.reduce((s, e) => s + (e.total_paye ?? 0), 0);
  const totalReste = enrollments.reduce((s, e) => s + (e.reste ?? 0), 0);
  const today = todayISO();
  const graceDays = settings?.duree_grace_jours ?? 7;

  return (
    <>
      <div className="mb-3">
        <Link
          to="/etudiants"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Étudiants
        </Link>
      </div>

      <PageHeader
        title={student.nom_complet}
        subtitle={`${student.telephone || "Sans téléphone"} · ${student.email || "Sans email"}`}
        action={
          isFinance ? (
            <Button
              className="h-11"
              onClick={() => setPayModal({ open: true, kind: "enrollment" })}
            >
              <Plus /> Paiement
            </Button>
          ) : null
        }
      />

      <Tabs defaultValue={isFinance ? "finances" : "identite"} className="space-y-5">
        <TabsList className="grid h-11 w-full grid-cols-2 rounded-xl">
          <TabsTrigger value="identite" className="h-9 rounded-lg">
            Identité
          </TabsTrigger>
          <TabsTrigger value="finances" className="h-9 rounded-lg">
            {isFinance ? "Finances" : "Inscriptions"}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="identite" className="space-y-4">
          <form onSubmit={saveIdentity} className="space-y-4 rounded-2xl border bg-card p-4">
            <Field
              label="Nom complet"
              hint="Tel que sur la pièce d'identité. Aucune copie de la pièce n'est conservée."
            >
              <Input
                required
                disabled={!isFinance}
                className="h-12"
                value={identityForm.nom_complet}
                onChange={(e) => setIdentityForm((f) => ({ ...f, nom_complet: e.target.value }))}
              />
            </Field>
            <Field label="Email">
              <Input
                type="email"
                disabled={!isFinance}
                className="h-12"
                value={identityForm.email}
                onChange={(e) => setIdentityForm((f) => ({ ...f, email: e.target.value }))}
              />
            </Field>
            <Field label="Téléphone">
              <Input
                type="tel"
                inputMode="tel"
                disabled={!isFinance}
                className="h-12"
                value={identityForm.telephone}
                onChange={(e) => setIdentityForm((f) => ({ ...f, telephone: e.target.value }))}
              />
            </Field>
            {isFinance && (
              <Button type="submit" className="h-12 w-full" disabled={savingIdentity}>
                {savingIdentity ? "Enregistrement…" : "Enregistrer les modifications"}
              </Button>
            )}
          </form>

          {isFinance && (
            <div className="rounded-2xl border bg-card p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold">Espace élève</div>
                  <p className="text-xs text-muted-foreground">
                    {student.user_id
                      ? "L'élève dispose d'un compte et peut consulter ses reçus via lien magique."
                      : "Créez son accès par email (aucune inscription libre possible)."}
                  </p>
                </div>
                {student.user_id ? (
                  <Pill kind="actif">
                    <UserCheck className="mr-1 size-3.5" /> Actif
                  </Pill>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-10 shrink-0"
                    disabled={creatingAccount}
                    onClick={handleCreateStudentAccount}
                  >
                    <UserPlus className="size-4" />{" "}
                    {creatingAccount ? "Création…" : "Créer l'accès"}
                  </Button>
                )}
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="finances" className="space-y-6">
          {!isFinance ? (
            <section className="space-y-3">
              <h2 className="text-base font-semibold">Promos inscrites</h2>
              {enrollments.length === 0 ? (
                <Empty>Aucune inscription à une promo.</Empty>
              ) : (
                enrollments.map((enr) => {
                  const promo = enr.promo_id ? promoMap.get(enr.promo_id) : undefined;
                  return (
                    <div
                      key={enr.enrollment_id}
                      className="flex items-center justify-between rounded-2xl border bg-card p-4"
                    >
                      <div>
                        <div className="font-semibold">{promo?.nom ?? "Promo"}</div>
                        <div className="text-xs text-muted-foreground">
                          Début {formatDate(promo?.date_debut)}
                        </div>
                      </div>
                      <Pill kind={enr.statut ?? "reservee"}>
                        {enrollmentLabels[enr.statut ?? "reservee"] ?? enr.statut}
                      </Pill>
                    </div>
                  );
                })
              )}
            </section>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <StatCard label="Payé (promos)" value={formatXAF(totalPaye)} tone="primary" />
                <StatCard
                  label="Reste dû"
                  value={formatXAF(totalReste)}
                  tone={totalReste > 0 ? "warning" : "default"}
                />
              </div>

              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold">Inscriptions aux promos</h2>
                  <Button variant="outline" size="sm" className="h-10" onClick={openEnrollModal}>
                    <GraduationCap className="size-4" /> Inscrire
                  </Button>
                </div>

                {enrollments.length === 0 ? (
                  <Empty>Aucune inscription pour cet étudiant.</Empty>
                ) : (
                  <div className="space-y-3">
                    {enrollments.map((enr) => {
                      const promo = enr.promo_id ? promoMap.get(enr.promo_id) : undefined;
                      const reste = enr.reste ?? 0;
                      return (
                        <div
                          key={enr.enrollment_id}
                          className="space-y-3 rounded-2xl border bg-card p-4"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="truncate font-semibold">{promo?.nom ?? "Promo"}</div>
                              <div className="text-xs text-muted-foreground">
                                Tarif :{" "}
                                {enr.type_tarif === "promo"
                                  ? `Promo (${enr.nom_promo_appliquee ?? "offre"})`
                                  : "Normal"}{" "}
                                · Limite {formatDate(enr.date_limite_paiement)}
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
                              <div className="font-semibold text-primary">
                                {formatXAF(enr.total_paye)}
                              </div>
                            </div>
                            <div>
                              <div className="text-muted-foreground">Reste dû</div>
                              <div className="font-bold">{formatXAF(reste)}</div>
                            </div>
                          </div>

                          {reste > 0 && enr.enrollment_id && (
                            <Button
                              size="sm"
                              className="h-10 w-full"
                              onClick={() =>
                                setPayModal({
                                  open: true,
                                  kind: "enrollment",
                                  enrollmentId: enr.enrollment_id ?? undefined,
                                })
                              }
                            >
                              <Wallet className="size-4" /> Encaisser un paiement
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold">Abonnements annuels</h2>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-10"
                    onClick={() => setMemOpen(true)}
                  >
                    <Plus className="size-4" /> Abonnement
                  </Button>
                </div>

                {memberships.length === 0 ? (
                  <Empty>Aucun abonnement enregistré.</Empty>
                ) : (
                  <div className="space-y-3">
                    {memberships.map((m) => {
                      const status = membershipStatus(m.date_fin, today, graceDays);
                      return (
                        <div
                          key={m.id}
                          className="flex items-center justify-between gap-3 rounded-2xl border bg-card p-4"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold">
                                {m.origine === "livre" ? "Membre Livre" : "Membre Programme"}
                              </span>
                              <Pill kind={status}>{membershipLabels[status]}</Pill>
                            </div>
                            <div className="text-xs text-muted-foreground">
                              Du {formatDate(m.date_debut)} au{" "}
                              <b className="text-foreground">{formatDate(m.date_fin)}</b>
                            </div>
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-10 shrink-0"
                            onClick={() =>
                              setPayModal({
                                open: true,
                                kind: "membership",
                                membershipId: m.id,
                              })
                            }
                          >
                            <RefreshCw className="size-4" /> Renouveler
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="space-y-3">
                <h2 className="text-lg font-semibold">Paiements & Reçus</h2>
                {payments.length === 0 ? (
                  <Empty>Aucun paiement enregistré pour cet étudiant.</Empty>
                ) : (
                  <div className="space-y-3">
                    {payments.map((p) => {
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
                              <div
                                className={`mt-1 text-lg font-bold ${isCancelled ? "line-through" : ""}`}
                              >
                                {formatXAF(p.montant)}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {objet} · {formatDate(p.date_paiement)} ·{" "}
                                {modeLabels[p.mode] ?? p.mode}
                                {p.reference_transaction ? ` · Réf ${p.reference_transaction}` : ""}
                              </div>
                            </div>
                            {isBoss && !isCancelled && (
                              <label className="flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium">
                                <Checkbox
                                  checked={p.verifie}
                                  onCheckedChange={(checked) =>
                                    toggleVerify(p.id, checked === true)
                                  }
                                />
                                Vérifié
                              </label>
                            )}
                          </div>

                          {isCancelled && p.motif_annulation && (
                            <div className="rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive">
                              Motif : {p.motif_annulation}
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
                                    nom: student.nom_complet,
                                    objet,
                                    reste: p.kind === "enrollment" ? (enr?.reste ?? null) : null,
                                    annule: isCancelled,
                                    periodePromotionnelle:
                                      p.kind === "enrollment" && enr?.type_tarif === "promo",
                                    nomPromo:
                                      p.kind === "enrollment"
                                        ? (enr?.nom_promo_appliquee ?? null)
                                        : null,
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
                                    nom: student.nom_complet,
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
              </section>
            </>
          )}
        </TabsContent>
      </Tabs>

      {/* Modal inscription promo */}
      <Dialog open={enrollOpen} onOpenChange={setEnrollOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Inscrire à une promo</DialogTitle>
          </DialogHeader>
          {availablePromos.length === 0 ? (
            <Empty>Aucune promo avec des places disponibles pour cet étudiant.</Empty>
          ) : (
            <form onSubmit={submitEnrollment} className="space-y-4">
              <Field label="Promo">
                <Select value={selectedPromoId} onValueChange={setSelectedPromoId}>
                  <SelectTrigger className="h-12">
                    <SelectValue placeholder="Choisir une promo" />
                  </SelectTrigger>
                  <SelectContent>
                    {availablePromos.map((p) => (
                      <SelectItem key={p.promo_id ?? ""} value={p.promo_id ?? ""}>
                        {p.nom} ({p.restantes} places restantes)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              {selectedPromo && (
                <Field
                  label="Tarif appliqué"
                  hint="Le prix convenu est figé définitivement à l'inscription."
                >
                  <div className="grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      onClick={() => setTarifType("normal")}
                      className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition-colors ${
                        tarifType === "normal" ? "border-primary bg-accent/60" : "bg-card"
                      }`}
                    >
                      <span className="font-medium">Tarif normal</span>
                      <span className="font-bold">{formatXAF(selectedPromo.prix_normal)}</span>
                    </button>

                    {selectedPromo.prix_promo != null && (
                      <button
                        type="button"
                        onClick={() => setTarifType("promo")}
                        className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition-colors ${
                          tarifType === "promo" ? "border-primary bg-accent/60" : "bg-card"
                        }`}
                      >
                        <span className="font-medium">
                          Tarif promo ({selectedPromo.nom_promo ?? "Offre"})
                        </span>
                        <span className="font-bold text-primary">
                          {formatXAF(selectedPromo.prix_promo)}
                        </span>
                      </button>
                    )}
                  </div>
                </Field>
              )}

              <Field label="Date limite de paiement">
                <Input
                  required
                  type="date"
                  className="h-12"
                  value={dateLimite}
                  onChange={(e) => setDateLimite(e.target.value)}
                />
              </Field>

              <Button type="submit" className="h-12 w-full" disabled={savingEnroll}>
                {savingEnroll ? "Inscription…" : "Confirmer l'inscription"}
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal création abonnement initial */}
      <Dialog open={memOpen} onOpenChange={setMemOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nouvel abonnement (1 an)</DialogTitle>
          </DialogHeader>
          <form onSubmit={submitMembership} className="space-y-4">
            <Field label="Origine">
              <Select
                value={memOrigin}
                onValueChange={(v) => setMemOrigin(v as "programme" | "livre")}
              >
                <SelectTrigger className="h-12">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="programme">Programme de coaching</SelectItem>
                  <SelectItem value="livre">Achat du livre</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field
              label="Date de début"
              hint="La date de fin (+1 an) est calculée automatiquement."
            >
              <Input
                required
                type="date"
                className="h-12"
                value={memDateDebut}
                onChange={(e) => setMemDateDebut(e.target.value)}
              />
            </Field>
            <p className="rounded-xl bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
              La création couvre 1 an. Chaque paiement d'abonnement est un renouvellement : il
              ajoute 1 an à la date de fin.
            </p>
            <Button type="submit" className="h-12 w-full" disabled={savingMem}>
              {savingMem ? "Création…" : "Créer l'abonnement"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <PaymentModal
        open={payModal.open}
        onOpenChange={(o) => setPayModal((m) => ({ ...m, open: o }))}
        defaultKind={payModal.kind}
        defaultStudentId={id}
        defaultEnrollmentId={payModal.enrollmentId}
        defaultMembershipId={payModal.membershipId}
      />

      <ProofPreviewDialog preuvePath={proofPath} onClose={() => setProofPath(null)} />
      <CancelPaymentDialog target={cancelTarget} onClose={() => setCancelTarget(null)} />
    </>
  );
}
