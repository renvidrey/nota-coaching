import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Empty, Field, PageHeader, Pill } from "@/components/nota/ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { addYearISO, formatDate, normalizePhone, parseImportDate } from "@/lib/format";
import { can } from "@/lib/session";

export const Route = createFileRoute("/_authenticated/import")({
  head: () => ({
    meta: [
      { title: "Import des membres — Nota Coachings" },
      { name: "description", content: "Importer des membres depuis Excel ou CSV." },
    ],
  }),
  component: ImportMembersPage,
});

type Origine = "programme" | "livre";

interface ParsedRow {
  rowIndex: number;
  nom_complet: string;
  email: string | null;
  telephone: string | null;
  origine: Origine;
  date_debut: string | null;
  date_fin: string | null;
  status: "valid" | "duplicate_db" | "duplicate_file" | "invalid";
  issue: string | null;
  existingStudentId: string | null;
  existingStudentName: string | null;
  selected: boolean;
}

function normalizeHeader(h: string): string {
  return h
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_");
}

function pickField(record: Record<string, unknown>, candidates: string[]): unknown {
  for (const [k, v] of Object.entries(record)) {
    const norm = normalizeHeader(k);
    if (candidates.includes(norm)) return v;
  }
  return undefined;
}

function parseOrigine(raw: unknown, fallback: Origine): Origine {
  const s = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (s.includes("livre")) return "livre";
  if (s.includes("prog")) return "programme";
  return fallback;
}

function ImportMembersPage() {
  const { session } = Route.useRouteContext();
  const qc = useQueryClient();
  const isFinance = can.finance(session.roles);

  const [defaultOrigine, setDefaultOrigine] = useState<Origine>("programme");
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [summary, setSummary] = useState<{ imported: number; skipped: number } | null>(null);

  const { data: existingStudents = [] } = useQuery({
    queryKey: ["students"],
    enabled: isFinance,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("students")
        .select("id, nom_complet, email, telephone");
      if (error) throw error;
      return data ?? [];
    },
  });

  const existingMaps = useMemo(() => {
    const byEmail = new Map<string, { id: string; nom: string }>();
    const byPhone = new Map<string, { id: string; nom: string }>();
    for (const s of existingStudents) {
      if (s.email) byEmail.set(s.email.trim().toLowerCase(), { id: s.id, nom: s.nom_complet });
      const tel = normalizePhone(s.telephone);
      if (tel) byPhone.set(tel, { id: s.id, nom: s.nom_complet });
    }
    return { byEmail, byPhone };
  }, [existingStudents]);

  if (!isFinance) {
    return (
      <>
        <PageHeader title="Import des membres" />
        <Empty>Cet écran est réservé à la direction et au secrétariat.</Empty>
      </>
    );
  }

  function downloadTemplate() {
    const csv =
      "nom_complet,email,telephone,date_debut,origine\nAmélie Ndong,amelie@exemple.com,+237690000001,2026-03-15,programme\nJean Mba,jean@exemple.com,+237690000002,15/06/2026,livre\n";
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "modele_import_nota.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSummary(null);
    setFileName(file.name);

    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        toast.error("Fichier vide ou illisible.");
        return;
      }
      const sheet = wb.Sheets[firstSheet];
      if (!sheet) {
        toast.error("Feuille introuvable.");
        return;
      }
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      if (rawRows.length === 0) {
        toast.error("Aucune ligne trouvée dans le fichier.");
        setRows([]);
        return;
      }

      const seenEmails = new Set<string>();
      const seenPhones = new Set<string>();

      const parsed: ParsedRow[] = rawRows.map((raw, idx) => {
        const nomRaw = pickField(raw, ["nom_complet", "nom", "etudiant", "membre", "full_name"]);
        const emailRaw = pickField(raw, ["email", "mail", "e_mail", "courriel"]);
        const telRaw = pickField(raw, ["telephone", "tel", "phone", "numero", "whatsapp"]);
        const dateRaw = pickField(raw, [
          "date_debut",
          "date_de_debut",
          "debut",
          "date",
          "start_date",
        ]);
        const origRaw = pickField(raw, ["origine", "origin", "source", "type"]);

        const nom_complet = String(nomRaw ?? "").trim();
        const emailClean =
          String(emailRaw ?? "")
            .trim()
            .toLowerCase() || null;
        const telStr = String(telRaw ?? "").trim() || null;
        const telNorm = normalizePhone(telStr);
        const date_debut = parseImportDate(dateRaw);
        const date_fin = date_debut ? addYearISO(date_debut) : null;
        const origine = parseOrigine(origRaw, defaultOrigine);

        if (!nom_complet || !date_debut) {
          return {
            rowIndex: idx + 2,
            nom_complet: nom_complet || "(Sans nom)",
            email: emailClean,
            telephone: telStr,
            origine,
            date_debut,
            date_fin,
            status: "invalid",
            issue: !nom_complet
              ? "Nom complet manquant"
              : `Date de début invalide (${String(dateRaw ?? "")})`,
            existingStudentId: null,
            existingStudentName: null,
            selected: false,
          };
        }

        const inFileDup =
          (emailClean && seenEmails.has(emailClean)) || (telNorm && seenPhones.has(telNorm));
        if (emailClean) seenEmails.add(emailClean);
        if (telNorm) seenPhones.add(telNorm);

        if (inFileDup) {
          return {
            rowIndex: idx + 2,
            nom_complet,
            email: emailClean,
            telephone: telStr,
            origine,
            date_debut,
            date_fin,
            status: "duplicate_file",
            issue: "Doublon dans ce fichier",
            existingStudentId: null,
            existingStudentName: null,
            selected: false,
          };
        }

        const dbMatch =
          (emailClean ? existingMaps.byEmail.get(emailClean) : undefined) ??
          (telNorm ? existingMaps.byPhone.get(telNorm) : undefined);

        if (dbMatch) {
          return {
            rowIndex: idx + 2,
            nom_complet,
            email: emailClean,
            telephone: telStr,
            origine,
            date_debut,
            date_fin,
            status: "duplicate_db",
            issue: `Existe déjà : ${dbMatch.nom} (ajoutera l'abonnement à sa fiche)`,
            existingStudentId: dbMatch.id,
            existingStudentName: dbMatch.nom,
            selected: false,
          };
        }

        return {
          rowIndex: idx + 2,
          nom_complet,
          email: emailClean,
          telephone: telStr,
          origine,
          date_debut,
          date_fin,
          status: "valid",
          issue: null,
          existingStudentId: null,
          existingStudentName: null,
          selected: true,
        };
      });

      setRows(parsed);
    } catch (err) {
      console.error(err);
      toast.error("Impossible de lire ce fichier Excel/CSV.");
    }
  }

  const selectedRows = rows.filter((r) => r.selected && r.status !== "invalid" && r.date_debut);
  const validCount = rows.filter((r) => r.status === "valid").length;
  const dupCount = rows.filter(
    (r) => r.status === "duplicate_db" || r.status === "duplicate_file",
  ).length;
  const invalidCount = rows.filter((r) => r.status === "invalid").length;

  async function runImport() {
    if (selectedRows.length === 0) return;
    setImporting(true);
    let imported = 0;
    let skipped = 0;

    for (const row of selectedRows) {
      try {
        let studentId = row.existingStudentId;
        if (!studentId) {
          const { data: createdStu, error: stuErr } = await supabase
            .from("students")
            .insert({
              nom_complet: row.nom_complet,
              email: row.email,
              telephone: row.telephone,
            })
            .select("id")
            .single();
          if (stuErr) throw stuErr;
          studentId = createdStu.id;
        }
        const { error: memErr } = await supabase.from("memberships").insert({
          student_id: studentId,
          origine: row.origine,
          date_debut: row.date_debut!,
        });
        if (memErr) throw memErr;
        imported += 1;
      } catch (err) {
        console.error(`Ligne ${row.rowIndex}:`, err);
        skipped += 1;
      }
    }

    setImporting(false);
    setSummary({ imported, skipped });
    toast.success(`${imported} membre(s) importé(s)`);
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["students"] }),
      qc.invalidateQueries({ queryKey: ["memberships"] }),
    ]);
  }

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
        title="Import des membres"
        subtitle="Excel (.xlsx) ou CSV avec calcul automatique de fin (+1 an)."
        action={
          <Button variant="outline" size="sm" className="h-10" onClick={downloadTemplate}>
            <Download className="size-4" /> Modèle
          </Button>
        }
      />

      <div className="mb-6 space-y-4 rounded-2xl border bg-card p-4">
        <Field label="Origine par défaut (si absente du fichier)">
          <Select value={defaultOrigine} onValueChange={(v) => setDefaultOrigine(v as Origine)}>
            <SelectTrigger className="h-12">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="programme">Programme</SelectItem>
              <SelectItem value="livre">Livre</SelectItem>
            </SelectContent>
          </Select>
        </Field>

        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed bg-muted/30 p-6 text-center hover:bg-muted/50">
          <FileSpreadsheet className="size-8 text-primary" />
          <div className="text-sm font-semibold">
            {fileName ? fileName : "Choisir un fichier Excel (.xlsx, .xls) ou CSV"}
          </div>
          <div className="text-xs text-muted-foreground">
            Colonnes attendues : nom_complet, email, telephone, date_debut
          </div>
          <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleFile} />
        </label>
      </div>

      {summary && (
        <div className="mb-6 rounded-2xl border bg-accent/60 p-4 text-sm">
          <div className="font-semibold text-accent-foreground">
            Import terminé : {summary.imported} ajouté(s), {summary.skipped} erreur(s)/ignoré(s).
          </div>
          <Link
            to="/abonnements"
            className="mt-1 inline-block font-semibold text-primary underline"
          >
            Voir les abonnements et relances
          </Link>
        </div>
      )}

      {rows.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border bg-card p-3 text-xs">
            <div className="flex flex-wrap gap-3">
              <span className="font-semibold text-success">{validCount} valides</span>
              <span className="font-semibold text-warning-foreground">{dupCount} doublons</span>
              <span className="font-semibold text-destructive">{invalidCount} invalides</span>
            </div>
            <Button
              className="h-10"
              disabled={selectedRows.length === 0 || importing}
              onClick={runImport}
            >
              <Upload className="size-4" />
              {importing ? "Importation…" : `Importer (${selectedRows.length})`}
            </Button>
          </div>

          <div className="space-y-2.5">
            {rows.map((r, i) => (
              <div
                key={`${r.rowIndex}-${i}`}
                className={`flex items-start gap-3 rounded-2xl border bg-card p-3.5 ${
                  r.status === "invalid" ? "border-destructive/40 bg-destructive/5" : ""
                }`}
              >
                <Checkbox
                  disabled={r.status === "invalid"}
                  checked={r.selected}
                  className="mt-1 size-5"
                  onCheckedChange={(checked) =>
                    setRows((prev) =>
                      prev.map((item, idx) =>
                        idx === i ? { ...item, selected: checked === true } : item,
                      ),
                    )
                  }
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="truncate font-semibold">
                      L{r.rowIndex} · {r.nom_complet}
                    </span>
                    {r.status === "valid" && (
                      <Pill kind="actif">
                        <CheckCircle2 className="mr-1 size-3" /> Prêt
                      </Pill>
                    )}
                    {(r.status === "duplicate_db" || r.status === "duplicate_file") && (
                      <Pill kind="a_renouveler">
                        <AlertTriangle className="mr-1 size-3" /> Doublon
                      </Pill>
                    )}
                    {r.status === "invalid" && (
                      <Pill kind="expiree">
                        <XCircle className="mr-1 size-3" /> Invalide
                      </Pill>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {r.telephone || "—"} · {r.email || "—"} ·{" "}
                    {r.origine === "livre" ? "Livre" : "Programme"}
                  </div>
                  {r.date_debut && r.date_fin && (
                    <div className="text-xs">
                      Début : <b>{formatDate(r.date_debut)}</b> → Fin auto :{" "}
                      <b className="text-primary">{formatDate(r.date_fin)}</b>
                    </div>
                  )}
                  {r.issue && <div className="text-xs font-medium text-destructive">{r.issue}</div>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
