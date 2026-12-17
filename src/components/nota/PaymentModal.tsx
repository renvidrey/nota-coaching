import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, CheckCircle2, Plus, Share2, Sparkles, Trash2 } from "lucide-react";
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
import { addYearISO, formatDate, formatXAF, todayISO, allowedPaymentModes, isAllowedPaymentMode, modeLabels, type PaymentMode } from "@/lib/format";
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

type MembershipOrigin = "programme" | "livre";
type ReceiptLineDraft = {
  id: string;
  description: string;
  quantity: string;
  unitPrice: string;
};

function blankLine(): ReceiptLineDraft {
  return { id: "line-1", description: "", quantity: "1", unitPrice: "" };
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
  const [newMembershipOrigin, setNewMembershipOrigin] = useState<MembershipOrigin>("programme");
  const [adresse, setAdresse] = useState("");
  const [lignes, setLignes] = useState<ReceiptLineDraft[]>([blankLine()]);
  const [remise, setRemise] = useState("0");
  const [tvaTaux, setTvaTaux] = useState("0");
  const [datePaiement, setDatePaiement] = useState<string>(todayISO());
  const [mode, setMode] = useState<PaymentMode>("orange_money");
  const [reference, setReference] = useState<string>("");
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
    setAdresse("");
    setRemise("0");
    setTvaTaux("0");
    setLignes([
      {
        ...blankLine(),
        description: defaultKind === "membership" ? "RENOUVELLEMENT ABONNEMENT (1 AN)" : "",
        unitPrice:
          defaultKind === "membership" && settings?.prix_renouvellement
            ? String(settings.prix_renouvellement)
            : "",
      },
    ]);
    setDatePaiement(todayISO());
    setMode("orange_money");
    setReference("");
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
    const firstLine = lignes[0];
    if (
      chosen &&
      lignes.length === 1 &&
      firstLine &&
      !firstLine.unitPrice &&
      (chosen.reste ?? 0) > 0
    ) {
      setLignes([
        {
          ...firstLine,
          description: chosen.promoNom.toUpperCase(),
          unitPrice: String(chosen.reste),
        },
      ]);
    }
  }, [open, kind, enrollments, enrollmentId, lignes]);

  useEffect(() => {
    if (!open || kind !== "membership") return;
    const targetId = membershipId || memberships[0]?.id || "";
    if (targetId && targetId !== membershipId) setMembershipId(targetId);
    const firstLine = lignes[0];
    if (lignes.length === 1 && firstLine && !firstLine.unitPrice && settings?.prix_renouvellement) {
      setLignes([
        {
          ...firstLine,
          description: "RENOUVELLEMENT ABONNEMENT (1 AN)",
          unitPrice: String(settings.prix_renouvellement),
        },
      ]);
    }
  }, [open, kind, memberships, membershipId, lignes, settings?.prix_renouvellement]);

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

  const parsedLines: ReceiptLine[] = lignes.map((line) => ({
    description: line.description.trim(),
    quantity: Number(line.quantity),
    unitPrice: Number(line.unitPrice),
  }));
  const parsedDiscount = Number(remise || 0);
  const parsedVatRate = Number(tvaTaux);
  const totals = calculateReceiptTotals(parsedLines, parsedDiscount, parsedVatRate);

  function updateLine(id: string, patch: Partial<Omit<ReceiptLineDraft, "id">>) {
    setLignes((current) =>
      current.map((line) => (line.id === id ? { ...line, ...patch } : line)),
    );
  }

  function addLine() {
    if (lignes.length >= 8) return;
    setLignes((current) => [
      ...current,
      { id: crypto.randomUUID(), description: "", quantity: "1", unitPrice: "" },
    ]);
  }

  function removeLine(id: string) {
    setLignes((current) => (current.length === 1 ? current : current.filter((line) => line.id !== id)));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!studentId) {
      toast.error("Choisissez un étudiant.");
      return;
    }
    if (lignes.some((line) => !line.unitPrice.trim() || !line.quantity.trim())) {
      toast.error("Renseignez la quantité et le prix unitaire de chaque prestation.");
      return;
    }
    const receiptError = validateReceiptInput(parsedLines, parsedDiscount, parsedVatRate);
    if (receiptError) {
      toast.error(receiptError);
      return;
    }
    const parsedMontant = totals.total;
    if (kind === "enrollment" && !enrollmentId) {
      toast.error("Choisissez une inscription.");
      return;
    }

    const cleanRef = reference.trim();
    setSaving(true);
    try {
      if (cleanRef) {
        const { data: existingRef, error: refCheckErr } = await supabase
          .from("payments")
          .select("id, numero_recu")
          .eq("statut", "valide")
          .ilike("reference_transaction", cleanRef)
          .maybeSingle();
        if (refCheckErr) throw refCheckErr;
        if (existingRef) {
          toast.error(
            `Référence déjà utilisée (reçu ${existingRef.numero_recu ?? "existant"}). Veuillez vérifier.`,
          );
          setSaving(false);
          return;
        }
      }

      const targetMembershipId = membershipId;
      if (kind === "membership" && !targetMembershipId) {
        toast.error("Créez d'abord l'abonnement initial de cet étudiant.");
        setSaving(false);
        return;
      }

      let preuvePath: string | null = null;
      if (proofFile) {
        const compressed = await compressImage(proofFile);
        const fileName = `${studentId}/${crypto.randomUUID()}.jpg`;
        const { error: uploadErr } = await supabase.storage
          .from("preuves")
          .upload(fileName, compressed, { contentType: "image/jpeg", upsert: false });
        if (uploadErr) throw uploadErr;
        preuvePath = fileName;
      }

      const { data: inserted, error: insertErr } = await supabase
        .from("payments")
        .insert({
          kind,
          enrollment_id: kind === "enrollment" ? enrollmentId : null,
          membership_id: kind === "membership" ? targetMembershipId : null,
          montant: parsedMontant,
          adresse_facturation: adresse.trim() || null,
          lignes_recu: parsedLines.map((line) => ({
            description: line.description,
            quantity: line.quantity,
            unit_price: line.unitPrice,
          })),
          remise: parsedDiscount,
          tva_taux: parsedVatRate,
          date_paiement: datePaiement,
          mode,
          reference_transaction: cleanRef || null,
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
                  setLignes([blankLine()]);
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
                  setLignes([
                    {
                      ...blankLine(),
                      description: "RENOUVELLEMENT ABONNEMENT (1 AN)",
                      unitPrice: settings?.prix_renouvellement
                        ? String(settings.prix_renouvellement)
                        : "",
                    },
                  ]);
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
                        setLignes([
                          {
                            ...blankLine(),
                            description: target.promoNom.toUpperCase(),
                            unitPrice: String(target.reste),
                          },
                        ]);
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
                    <b className="text-foreground">{formatXAF(selectedEnrollment.reste)}</b>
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
                      <p className="flex items-center gap-1 text-xs text-primary">
                        <Sparkles className="size-3.5" />
                        Ce paiement prolongera automatiquement jusqu'au{" "}
                        <b>{formatDate(addYearISO(selectedMembership.date_fin))}</b>.
                      </p>
                    )}
                  </>
                ) : (
                  <div className="space-y-3 rounded-xl border bg-muted/40 p-3">
                    <p className="text-xs text-muted-foreground">
                      Cet étudiant n'a pas encore d'abonnement. Créez d'abord son abonnement initial
                      (1 an à partir de la date choisie) avant d'enregistrer un renouvellement.
                    </p>
                    <div className="flex gap-2">
                      <Select
                        value={newMembershipOrigin}
                        onValueChange={(v) => setNewMembershipOrigin(v as MembershipOrigin)}
                      >
                        <SelectTrigger className="h-10 flex-1 bg-background">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="programme">Origine : Programme</SelectItem>
                          <SelectItem value="livre">Origine : Livre</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button
                        type="button"
                        variant="secondary"
                        className="h-10 shrink-0"
                        disabled={saving}
                        onClick={async () => {
                          setSaving(true);
                          const { data: createdMem, error: memErr } = await supabase
                            .from("memberships")
                            .insert({
                              student_id: studentId,
                              origine: newMembershipOrigin,
                              date_debut: datePaiement,
                            })
                            .select("*")
                            .single();
                          setSaving(false);
                          if (memErr) {
                            toast.error(memErr.message);
                            return;
                          }
                          toast.success(
                            `Abonnement initial créé (fin ${formatDate(createdMem.date_fin)})`,
                          );
                          setMembershipId(createdMem.id);
                          qc.invalidateQueries({
                            queryKey: ["student_memberships_modal", studentId],
                          });
                          qc.invalidateQueries({ queryKey: ["student_detail"] });
                          qc.invalidateQueries({ queryKey: ["memberships"] });
                        }}
                      >
                        Créer (1 an)
                      </Button>
                    </div>
                  </div>
                )}
              </Field>
            )}

            <Field label="Adresse de facturation" hint="Facultative, elle sera imprimée sur le reçu">
              <Input
                className="h-12"
                value={adresse}
                onChange={(e) => setAdresse(e.target.value)}
                placeholder="Quartier, ville"
                maxLength={120}
              />
            </Field>

            <section className="space-y-3 rounded-2xl border bg-muted/20 p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold">Prestations du reçu</h3>
                  <p className="text-xs text-muted-foreground">Le total est calculé automatiquement.</p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 shrink-0"
                  onClick={addLine}
                  disabled={lignes.length >= 8}
                >
                  <Plus className="size-4" /> Ajouter une ligne
                </Button>
              </div>

              {lignes.map((line, index) => (
                <div key={line.id} className="space-y-3 rounded-xl border bg-card p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-muted-foreground">
                      Ligne {index + 1}
                    </span>
                    {lignes.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2 text-destructive hover:bg-destructive/10 hover:text-destructive"
                        aria-label={`Supprimer la ligne ${index + 1}`}
                        onClick={() => removeLine(line.id)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    )}
                  </div>
                  <Field label="Description">
                    <Input
                      required
                      className="h-11"
                      value={line.description}
                      onChange={(e) => updateLine(line.id, { description: e.target.value })}
                      placeholder="Ex. 90 DAYS TRAINING"
                      maxLength={80}
                    />
                  </Field>
                  <div className="grid grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] gap-3">
                    <Field label="Quantité">
                      <Input
                        required
                        type="number"
                        min={1}
                        step={1}
                        inputMode="numeric"
                        className="h-11"
                        value={line.quantity}
                        onChange={(e) => updateLine(line.id, { quantity: e.target.value })}
                      />
                    </Field>
                    <Field label="Prix unitaire (XAF)">
                      <Input
                        required
                        type="number"
                        min={0}
                        step={1}
                        inputMode="numeric"
                        className="h-11"
                        value={line.unitPrice}
                        onChange={(e) => updateLine(line.id, { unitPrice: e.target.value })}
                        placeholder="90000"
                      />
                    </Field>
                  </div>
                </div>
              ))}
            </section>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Remise (XAF)">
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
              <Field label="TVA">
                <Select value={tvaTaux} onValueChange={setTvaTaux}>
                  <SelectTrigger className="h-12">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">Non appliquée</SelectItem>
                    <SelectItem value="19.25">19,25 %</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <div className="rounded-2xl bg-primary p-4 text-primary-foreground">
              <div className="flex items-center justify-between gap-3 text-xs text-primary-foreground/75">
                <span>Sous-total {Number.isFinite(totals.subtotal) ? formatXAF(totals.subtotal) : "—"}</span>
                <span>TVA {Number.isFinite(totals.vatAmount) ? formatXAF(totals.vatAmount) : "—"}</span>
              </div>
              <div className="mt-1 flex items-end justify-between gap-3">
                <span className="text-sm font-semibold">Total à encaisser</span>
                <span className="text-2xl font-extrabold">
                  {Number.isFinite(totals.total) ? formatXAF(totals.total) : "—"}
                </span>
              </div>
            </div>

            <Field label="Date du paiement">
              <Input
                required
                type="date"
                className="h-12"
                value={datePaiement}
                onChange={(e) => setDatePaiement(e.target.value)}
              />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Mode">
                <Select value={mode} onValueChange={(v) => { if (isAllowedPaymentMode(v)) setMode(v); }}>
                  <SelectTrigger className="h-12">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {allowedPaymentModes.map((paymentMode) => (
                      <SelectItem key={paymentMode} value={paymentMode}>{modeLabels[paymentMode]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Référence" hint="Unique parmi les paiements valides">
                <Input
                  className="h-12"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="OM-123456"
                />
              </Field>
            </div>

            <Field
              label="Photo de preuve (optionnel)"
              hint="Compressée automatiquement avant envoi privé"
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
