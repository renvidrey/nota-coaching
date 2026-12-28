import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, CheckCircle2, Share2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Field } from "@/components/nota/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  addYearISO,
  formatDate,
  formatXAF,
  todayISO,
  allowedPaymentModes,
  isAllowedPaymentMode,
  modeLabels,
  type PaymentMode,
} from "@/lib/format";
import { compressImage } from "@/lib/image";
import {
  formatPaymentError,
  generateAndShareReceipt,
  receiptDataFromPayment,
} from "@/lib/payments";
import type { ReceiptData } from "@/lib/receipt";
import {
  calculateReceiptTotals,
  validateReceiptInput,
  type ReceiptLine,
} from "@/lib/receipt-rules";

export interface PaymentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultKind?: "enrollment" | "membership" | undefined;
  defaultStudentId?: string | undefined;
  defaultEnrollmentId?: string | undefined;
  defaultMembershipId?: string | undefined;
  onSuccess?: (() => void) | undefined;
}

export function PaymentModal({
  open,
  onOpenChange,
  defaultKind = "enrollment",
  defaultStudentId,
  defaultEnrollmentId,
  defaultMembershipId,
  onSuccess,
}: PaymentModalProps) {
  const qc = useQueryClient();

  const [kind, setKind] = useState<"enrollment" | "membership">(defaultKind);
  const [studentId, setStudentId] = useState<string>(defaultStudentId ?? "");
  const [enrollmentId, setEnrollmentId] = useState<string>(defaultEnrollmentId ?? "");
  const [membershipId, setMembershipId] = useState<string>(defaultMembershipId ?? "");
  const [montant, setMontant] = useState("");
  const [remise, setRemise] = useState("0");
  const [pays, setPays] = useState("");
  const [ville, setVille] = useState("");
  const [datePaiement, setDatePaiement] = useState<string>(todayISO());
  const [mode, setMode] = useState<PaymentMode>("orange_money");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [receipt, setReceipt] = useState<{ data: ReceiptData; newDateFin?: string | null } | null>(
    null,
  );

  const { data: students = [] } = useQuery({
    queryKey: ["students_min"],
    enabled: open && !defaultStudentId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("students")
        .select("id, nom_complet, telephone")
        .order("nom_complet");
      if (error) throw error;
      return data;
    },
  });

  const { data: selectedStudent } = useQuery({
    queryKey: ["student_one", studentId],
    enabled: open && !!studentId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("students")
        .select("id, nom_complet")
        .eq("id", studentId)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const { data: settings } = useQuery({
    queryKey: ["settings"],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase.from("settings").select("*").eq("id", 1).maybeSingle();
      if (error) throw error;
      return data ?? { id: 1, prix_renouvellement: 25000, duree_grace_jours: 7 };
    },
  });

  const { data: enrollments = [] } = useQuery({
    queryKey: ["student_enrollments_modal", studentId],
    enabled: open && !!studentId,
    queryFn: async () => {
      const [{ data: balances, error: bErr }, { data: promos, error: pErr }] = await Promise.all([
        supabase
          .from("enrollment_balances")
          .select("*")
          .eq("student_id", studentId)
          .order("created_at", { ascending: false }),
        supabase.from("promos").select("id, nom"),
      ]);
      if (bErr) throw bErr;
      if (pErr) throw pErr;
      const promoMap = new Map((promos ?? []).map((p) => [p.id, p.nom]));
      return (balances ?? []).map((b) => ({
        ...b,
        promoNom: b.promo_id ? (promoMap.get(b.promo_id) ?? "Promo") : "Promo",
      }));
    },
  });

  const { data: memberships = [] } = useQuery({
    queryKey: ["student_memberships_modal", studentId],
    enabled: open && !!studentId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("memberships")
        .select("*")
        .eq("student_id", studentId)
        .order("date_fin", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    if (!open) return;
    setKind(defaultKind);
    setStudentId(defaultStudentId ?? "");
    setEnrollmentId(defaultEnrollmentId ?? "");
    setMembershipId(defaultMembershipId ?? "");
    setMontant(defaultKind === "membership" ? String(settings?.prix_renouvellement ?? "") : "");
    setRemise("0");
    setPays("");
    setVille("");
    setDatePaiement(todayISO());
    setMode("orange_money");
    setProofFile(null);
    setProofPreviewUrl(null);
    setReceipt(null);
  }, [
    open,
    defaultKind,
    defaultStudentId,
    defaultEnrollmentId,
    defaultMembershipId,
    settings?.prix_renouvellement,
  ]);

  useEffect(() => {
    if (!open || kind !== "enrollment") return;
    const targetId = enrollmentId || enrollments[0]?.enrollment_id || "";
    if (targetId && targetId !== enrollmentId) setEnrollmentId(targetId);
    const chosen = enrollments.find((e) => e.enrollment_id === targetId);
    if (chosen && !montant && (chosen.reste ?? 0) > 0) {
      setMontant(String(chosen.reste));
    }
  }, [open, kind, enrollments, enrollmentId, montant]);

  useEffect(() => {
    if (!open || kind !== "membership") return;
    const targetId = membershipId || memberships[0]?.id || "";
    if (targetId && targetId !== membershipId) setMembershipId(targetId);
    if (!montant && settings?.prix_renouvellement) {
      setMontant(String(settings.prix_renouvellement));
    }
  }, [open, kind, memberships, membershipId, montant, settings?.prix_renouvellement]);

  useEffect(() => {
    return () => {
      if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
    };
  }, [proofPreviewUrl]);

  const selectedEnrollment = useMemo(
    () => enrollments.find((e) => e.enrollment_id === enrollmentId),
    [enrollments, enrollmentId],
  );
  const selectedMembership = useMemo(
    () => memberships.find((m) => m.id === membershipId),
    [memberships, membershipId],
  );

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setProofFile(file);
    if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
    setProofPreviewUrl(file ? URL.createObjectURL(file) : null);
  }

  const montantValue = Number(montant.replace(/\s/g, ""));
  const parsedDiscount = kind === "enrollment" ? Number(remise || 0) : 0;
  const lineDescription =
    kind === "enrollment"
      ? (selectedEnrollment?.promoNom ?? "INSCRIPTION PROGRAMME").toUpperCase()
      : "RENOUVELLEMENT ABONNEMENT (1 AN)";
  const parsedLines: ReceiptLine[] = [
    {
      description: lineDescription,
      quantity: 1,
      unitPrice: Number.isFinite(montantValue) && montantValue > 0 ? montantValue : 0,
    },
  ];
  const totals = calculateReceiptTotals(parsedLines, parsedDiscount, 0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!studentId) {
      toast.error("Choisissez un étudiant.");
      return;
    }
    if (!montant.trim() || !Number.isInteger(montantValue) || montantValue <= 0) {
      toast.error("Saisissez un montant entier supérieur à 0 XAF.");
      return;
    }
    if (kind === "enrollment" && !enrollmentId) {
      toast.error("Choisissez une inscription.");
      return;
    }
    if (kind === "enrollment" && !pays.trim()) {
      toast.error("Indiquez le pays de l'étudiant (adresse sur le reçu).");
      return;
    }
    if (!proofFile) {
      toast.error("Ajoutez la capture d'écran du paiement : la photo de preuve est obligatoire.");
      return;
    }
    const receiptError = validateReceiptInput(parsedLines, parsedDiscount, 0);
    if (receiptError) {
      toast.error(receiptError);
      return;
    }
    const parsedMontant = totals.total;
    const adresseFacturation =
      kind === "enrollment" ? [pays.trim(), ville.trim()].filter(Boolean).join(", ") || null : null;

    setSaving(true);
    try {
      const targetMembershipId = membershipId;
      if (kind === "membership" && !targetMembershipId) {
        toast.error("Créez d'abord l'abonnement initial de cet étudiant depuis sa fiche.");
        setSaving(false);
        return;
      }

      const compressed = await compressImage(proofFile);
      const fileName = `${studentId}/${crypto.randomUUID()}.jpg`;
      const { error: uploadErr } = await supabase.storage
        .from("preuves")
        .upload(fileName, compressed, { contentType: "image/jpeg", upsert: false });
      if (uploadErr) throw uploadErr;
      const preuvePath = fileName;

      const { data: inserted, error: insertErr } = await supabase
        .from("payments")
        .insert({
          kind,
          enrollment_id: kind === "enrollment" ? enrollmentId : null,
          membership_id: kind === "membership" ? targetMembershipId : null,
          montant: parsedMontant,
          adresse_facturation: adresseFacturation,
          lignes_recu: parsedLines.map((line) => ({
            description: line.description,
            quantity: line.quantity,
            unit_price: line.unitPrice,
          })),
          remise: parsedDiscount,
          tva_taux: 0,
          date_paiement: datePaiement,
          mode,
          preuve_path: preuvePath,
        })
        .select("*")
        .single();

      if (insertErr) throw insertErr;

      let reste: number | null = null;
      let newDateFin: string | null = null;
      if (kind === "enrollment") {
        const { data: updatedBal } = await supabase
          .from("enrollment_balances")
          .select("reste")
          .eq("enrollment_id", enrollmentId)
          .maybeSingle();
        reste = updatedBal?.reste ?? null;
      } else if (targetMembershipId) {
        const { data: updatedMem } = await supabase
          .from("memberships")
          .select("date_fin")
          .eq("id", targetMembershipId)
          .maybeSingle();
        newDateFin = updatedMem?.date_fin ?? null;
      }

      const studentName =
        selectedStudent?.nom_complet ??
        students.find((s) => s.id === studentId)?.nom_complet ??
        "Étudiant";

      const receiptData = receiptDataFromPayment(inserted, {
        nom: studentName,
        objet:
          kind === "enrollment"
            ? (selectedEnrollment?.promoNom ?? "Inscription programme")
            : "Renouvellement abonnement (1 an)",
        reste,
        periodePromotionnelle: kind === "enrollment" && selectedEnrollment?.type_tarif === "promo",
        nomPromo: kind === "enrollment" ? (selectedEnrollment?.nom_promo_appliquee ?? null) : null,
      });

      setReceipt({ data: receiptData, newDateFin });
      toast.success(`Paiement enregistré (${receiptData.numero})`);

      await Promise.all([
        qc.invalidateQueries({ queryKey: ["payments"] }),
        qc.invalidateQueries({ queryKey: ["promo_stats"] }),
        qc.invalidateQueries({ queryKey: ["student_detail"] }),
        qc.invalidateQueries({ queryKey: ["memberships"] }),
        qc.invalidateQueries({ queryKey: ["student_enrollments_modal"] }),
        qc.invalidateQueries({ queryKey: ["student_memberships_modal"] }),
      ]);
      onSuccess?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erreur lors de l'enregistrement.";
      toast.error(formatPaymentError(msg));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{receipt ? "Paiement enregistré" : "Enregistrer un paiement"}</DialogTitle>
        </DialogHeader>

        {receipt ? (
          <div className="space-y-4">
            <div className="rounded-2xl border bg-accent/50 p-4 text-center">
              <CheckCircle2 className="mx-auto mb-2 size-10 text-primary" />
              <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Reçu {receipt.data.numero}
              </div>
              <div className="mt-1 text-2xl font-extrabold text-primary">
                {formatXAF(receipt.data.montant)}
              </div>
              <div className="mt-1 text-sm font-medium">{receipt.data.nom}</div>
              <div className="text-xs text-muted-foreground">
                {receipt.data.lignes.map((line) => line.description).join(" · ")}
              </div>
              {receipt.data.reste !== null && (
                <div className="mt-2 text-sm font-semibold">
                  {receipt.data.reste === 0
                    ? "Inscription soldée ✓"
                    : `Reste dû : ${formatXAF(receipt.data.reste)}`}
                </div>
              )}
              {receipt.newDateFin && (
                <div className="mt-2 text-sm font-semibold text-primary">
                  Nouvelle date de fin : {formatDate(receipt.newDateFin)}
                </div>
              )}
            </div>
            <Button
              type="button"
              className="h-12 w-full text-base"
              onClick={() => generateAndShareReceipt(receipt.data)}
            >
              <Share2 className="size-5" /> Partager le reçu (WhatsApp)
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-11 w-full"
              onClick={() => onOpenChange(false)}
            >
              Fermer
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted p-1">
              <button
                type="button"
                className={`h-10 rounded-lg text-sm font-semibold transition-colors ${
                  kind === "enrollment"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground"
                }`}
                onClick={() => {
                  setKind("enrollment");
                  setMontant("");
                  setRemise("0");
                }}
              >
                Inscription promo
              </button>
              <button
                type="button"
                className={`h-10 rounded-lg text-sm font-semibold transition-colors ${
                  kind === "membership"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground"
                }`}
                onClick={() => {
                  setKind("membership");
                  setMontant(
                    settings?.prix_renouvellement ? String(settings.prix_renouvellement) : "",
                  );
                  setRemise("0");
                }}
              >
                Abonnement (1 an)
              </button>
            </div>

            {!defaultStudentId && (
              <Field label="Étudiant">
                <Select
                  value={studentId}
                  onValueChange={(v) => {
                    setStudentId(v);
                    setEnrollmentId("");
                    setMembershipId("");
                  }}
                >
                  <SelectTrigger className="h-12">
                    <SelectValue placeholder="Choisir un étudiant" />
                  </SelectTrigger>
                  <SelectContent>
                    {students.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.nom_complet} {s.telephone ? `(${s.telephone})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}

            {studentId && kind === "enrollment" && (
              <Field label="Inscription concernée">
                {enrollments.length === 0 ? (
                  <p className="rounded-xl border border-dashed p-3 text-xs text-muted-foreground">
                    Cet étudiant n'a aucune inscription. Inscrivez-le d'abord depuis sa fiche.
                  </p>
                ) : (
                  <Select
                    value={enrollmentId}
                    onValueChange={(v) => {
                      setEnrollmentId(v);
                      const target = enrollments.find((item) => item.enrollment_id === v);
                      if (target && (target.reste ?? 0) > 0) {
                        setMontant(String(target.reste));
                      }
                    }}
                  >
                    <SelectTrigger className="h-12">
                      <SelectValue placeholder="Choisir une promo" />
                    </SelectTrigger>
                    <SelectContent>
                      {enrollments.map((enr) => (
                        <SelectItem
                          key={enr.enrollment_id ?? enr.promo_id}
                          value={enr.enrollment_id ?? ""}
                        >
                          {enr.promoNom} —{" "}
                          {(enr.reste ?? 0) === 0 ? "Soldée" : `Reste : ${formatXAF(enr.reste)}`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                {selectedEnrollment && (
                  <p className="text-xs text-muted-foreground">
                    Prix convenu : {formatXAF(selectedEnrollment.prix_convenu)} · Payé :{" "}
                    {formatXAF(selectedEnrollment.total_paye)} · Reste :{" "}
                    <b className="text-foreground">{formatXAF(selectedEnrollment.reste)}</b> ·
                    Période promotionnelle :{" "}
                    <b className="text-foreground">
                      {selectedEnrollment.type_tarif === "promo"
                        ? `Oui${selectedEnrollment.nom_promo_appliquee ? ` (${selectedEnrollment.nom_promo_appliquee})` : ""}`
                        : "Non"}
                    </b>
                  </p>
                )}
              </Field>
            )}

            {studentId && kind === "membership" && (
              <Field label="Abonnement annuel">
                {memberships.length > 0 ? (
                  <>
                    <Select value={membershipId} onValueChange={setMembershipId}>
                      <SelectTrigger className="h-12">
                        <SelectValue placeholder="Choisir un abonnement" />
                      </SelectTrigger>
                      <SelectContent>
                        {memberships.map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.origine === "livre" ? "Livre" : "Programme"} — Fin :{" "}
                            {formatDate(m.date_fin)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {selectedMembership && (
                      <>
                        <p className="flex items-center gap-1 text-xs text-primary">
                          <Sparkles className="size-3.5" />
                          Ce paiement prolongera automatiquement jusqu'au{" "}
                          <b>{formatDate(addYearISO(selectedMembership.date_fin))}</b>.
                        </p>
                        {selectedMembership.date_fin < todayISO() && (
                          <p className="rounded-xl bg-brand-orange-soft px-3 py-2 text-xs text-warning-foreground">
                            Abonnement expiré : le renouvellement ajoute 1 an à l'ancienne date de
                            fin, pas à la date du paiement. Vérifiez la nouvelle date avant de
                            valider.
                          </p>
                        )}
                      </>
                    )}
                  </>
                ) : (
                  <div className="rounded-xl border bg-muted/40 p-3">
                    <p className="text-xs text-muted-foreground">
                      Cet étudiant n'a pas encore d'abonnement annuel. Créez d'abord l'abonnement
                      initial (1 an) depuis sa fiche (bouton « Abonnement »), puis revenez
                      enregistrer un renouvellement.
                    </p>
                  </div>
                )}
              </Field>
            )}

            {kind === "enrollment" && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Pays" hint="Imprimé sur le reçu">
                  <Input
                    required
                    className="h-12"
                    value={pays}
                    onChange={(e) => setPays(e.target.value)}
                    placeholder="Cameroun"
                    maxLength={60}
                  />
                </Field>
                <Field label="Ville" hint="Facultative">
                  <Input
                    className="h-12"
                    value={ville}
                    onChange={(e) => setVille(e.target.value)}
                    placeholder="Douala"
                    maxLength={60}
                  />
                </Field>
              </div>
            )}

            {kind === "enrollment" ? (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Montant (XAF)" hint="Avant remise éventuelle">
                  <Input
                    required
                    type="number"
                    min={1}
                    step={1}
                    inputMode="numeric"
                    className="h-12 text-base"
                    value={montant}
                    onChange={(e) => setMontant(e.target.value)}
                    placeholder="25000"
                  />
                </Field>
                <Field label="Remise (XAF)" hint="Facultative">
                  <Input
                    required
                    type="number"
                    min={0}
                    step={1}
                    inputMode="numeric"
                    className="h-12"
                    value={remise}
                    onChange={(e) => setRemise(e.target.value)}
                  />
                </Field>
              </div>
            ) : (
              <div className="rounded-xl border bg-muted/40 px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-medium">Renouvellement annuel</span>
                  <span className="text-base font-bold">
                    {Number.isFinite(totals.total) ? formatXAF(totals.total) : "—"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Montant fixé par le tarif de renouvellement.
                </p>
              </div>
            )}

            <div className="rounded-2xl bg-primary p-4 text-primary-foreground">
              <div className="flex items-center justify-between gap-3 text-xs text-primary-foreground/75">
                <span>
                  Montant {Number.isFinite(totals.subtotal) ? formatXAF(totals.subtotal) : "—"}
                </span>
                {parsedDiscount > 0 && (
                  <span>
                    Remise {Number.isFinite(totals.discount) ? formatXAF(totals.discount) : "—"}
                  </span>
                )}
              </div>
              <div className="mt-1 flex items-end justify-between gap-3">
                <span className="text-sm font-semibold">Total à encaisser</span>
                <span className="text-2xl font-extrabold">
                  {Number.isFinite(totals.total) ? formatXAF(totals.total) : "—"}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Date du paiement">
                <Input
                  required
                  type="date"
                  className="h-12"
                  value={datePaiement}
                  onChange={(e) => setDatePaiement(e.target.value)}
                />
              </Field>
              <Field label="Mode">
                <Select
                  value={mode}
                  onValueChange={(v) => {
                    if (isAllowedPaymentMode(v)) setMode(v);
                  }}
                >
                  <SelectTrigger className="h-12">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {allowedPaymentModes.map((paymentMode) => (
                      <SelectItem key={paymentMode} value={paymentMode}>
                        {modeLabels[paymentMode]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <Field
              label="Photo de preuve (obligatoire)"
              hint="Capture du paiement Orange Money / MTN. Compressée automatiquement avant envoi privé."
            >
              <label className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed bg-muted/30 px-4 text-sm font-medium hover:bg-muted/60">
                <Camera className="size-4 text-primary" />
                <span className="truncate">
                  {proofFile ? proofFile.name : "Prendre / choisir une photo"}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={handleFileChange}
                />
              </label>
              {proofPreviewUrl && (
                <img
                  src={proofPreviewUrl}
                  alt="Aperçu preuve"
                  className="mt-2 h-28 w-full rounded-xl border object-cover"
                />
              )}
            </Field>

            <Button
              type="submit"
              className="h-12 w-full text-base"
              disabled={
                saving ||
                (kind === "enrollment" && enrollments.length === 0) ||
                (kind === "membership" && memberships.length === 0)
              }
            >
              {saving ? "Enregistrement…" : "Valider le paiement"}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
