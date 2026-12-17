import { describe, expect, it } from "vitest";
import { formatXAF, membershipStatus, parseImportDate, addYearISO, isAllowedPaymentMode } from "@/lib/format";

describe("règles Nota", () => {
  it("accepte uniquement Orange Money et MTN Money pour les nouveaux paiements", () => {
    expect(isAllowedPaymentMode("orange_money")).toBe(true);
    expect(isAllowedPaymentMode("mtn_money")).toBe(true);
    expect(isAllowedPaymentMode("mobile_money")).toBe(false);
    expect(isAllowedPaymentMode("especes")).toBe(false);
    expect(isAllowedPaymentMode("virement")).toBe(false);
  });
  it("formate les montants en XAF entiers", () => {
    expect(formatXAF(25000)).toBe("25 000 XAF");
  });
  it("date de fin = début + 1 an", () => {
    expect(addYearISO("2026-03-15")).toBe("2027-03-15");
  });
  it("statut abonnement", () => {
    expect(membershipStatus("2027-03-01", "2027-01-01", 7)).toBe("actif");
    expect(membershipStatus("2027-01-20", "2027-01-01", 7)).toBe("a_renouveler");
    expect(membershipStatus("2027-01-01", "2027-01-06", 7)).toBe("en_grace");
    expect(membershipStatus("2027-01-01", "2027-01-09", 7)).toBe("a_retirer");
  });
  it("rejette les dates invalides à l'import", () => {
    expect(parseImportDate("31/02/2026")).toBeNull();
    expect(parseImportDate("15/03/2026")).toBe("2026-03-15");
    expect(parseImportDate("abc")).toBeNull();
  });
});
