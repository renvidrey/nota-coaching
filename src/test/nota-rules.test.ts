import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { can, type AppRole } from "@/lib/session";
import { formatPaymentError } from "@/lib/payments";
import { addYearISO, formatXAF, membershipStatus, parseImportDate } from "@/lib/format";

describe("Droits par rôle (Nota Coachings)", () => {
  const cases: { role: AppRole; staff: boolean; finance: boolean; boss: boolean }[] = [
    { role: "boss", staff: true, finance: true, boss: true },
    { role: "secretaire", staff: true, finance: true, boss: false },
    { role: "moderateur", staff: true, finance: false, boss: false },
    { role: "eleve", staff: false, finance: false, boss: false },
  ];

  it.each(cases)("applique les permissions pour $role", ({ role, staff, finance, boss }) => {
    expect(can.staff([role])).toBe(staff);
    expect(can.finance([role])).toBe(finance);
    expect(can.boss([role])).toBe(boss);
  });
});

describe("Règles paiements et formats", () => {
  it("traduit les erreurs PostgreSQL métier en français", () => {
    expect(formatPaymentError("REFERENCE_DEJA_UTILISEE: OM-123")).toContain("déjà été utilisée");
    expect(formatPaymentError("Aucun paiement ne peut être supprimé")).toContain(
      "Suppression impossible",
    );
    expect(formatPaymentError("Le motif d'annulation est obligatoire.")).toContain("obligatoire");
    expect(formatPaymentError("Seul le boss peut vérifier un paiement.")).toContain("Seul le boss");
  });

  it("formate XAF en entiers avec espace", () => {
    expect(formatXAF(0)).toBe("0 XAF");
    expect(formatXAF(25000)).toBe("25 000 XAF");
    expect(formatXAF(150000.4)).toBe("150 000 XAF");
  });

  it("gère le cycle complet d'abonnement (actif, J-30, grâce 7j, à retirer)", () => {
    expect(addYearISO("2026-12-10")).toBe("2027-12-10");
    expect(membershipStatus("2027-02-01", "2026-12-10", 7)).toBe("actif");
    expect(membershipStatus("2027-01-05", "2026-12-10", 7)).toBe("a_renouveler");
    expect(membershipStatus("2026-12-05", "2026-12-10", 7)).toBe("en_grace");
    expect(membershipStatus("2026-12-01", "2026-12-10", 7)).toBe("a_retirer");
  });

  it("valide les dates Excel/CSV et rejette les dates invalides", () => {
    expect(parseImportDate("2026-03-15")).toBe("2026-03-15");
    expect(parseImportDate("15/03/2026")).toBe("2026-03-15");
    expect(parseImportDate("29/02/2026")).toBeNull();
    expect(parseImportDate(46096)).toBe("2026-03-15");
  });
});

describe("Verrous SQL & RLS (schema migrations)", () => {
  const migration0 = readFileSync(
    path.resolve(process.cwd(), "drizzle/migrations/0000_nota_core.sql"),
    "utf8",
  );
  const migration1 = readFileSync(
    path.resolve(process.cwd(), "drizzle/migrations/0001_preuves_policies_capacity.sql"),
    "utf8",
  );

  it("interdit tout DELETE sur payments (revoke + trigger)", () => {
    expect(migration0).toContain("revoke delete on public.payments from authenticated;");
    expect(migration0).toContain(
      "create trigger payment_no_delete before delete on public.payments",
    );
  });

  it("verrouille la vérification au boss et impose le motif d'annulation", () => {
    expect(migration0).toContain("if not public.has_role(auth.uid(), 'boss') then raise exception");
    expect(migration0).toContain("Le motif d''annulation est obligatoire.");
  });

  it("cloisonne les données de l'élève via my_student_ids() et RLS sur toutes les tables", () => {
    for (const table of [
      "profiles",
      "user_roles",
      "settings",
      "promos",
      "students",
      "enrollments",
      "memberships",
      "payments",
      "audit_log",
    ]) {
      expect(migration0).toContain(`alter table public.${table} enable row level security;`);
    }
    expect(migration0).toContain("student_id in (select public.my_student_ids())");
    expect(migration1).toContain("bucket_id = 'preuves'");
  });
});
