import { describe, expect, it } from "vitest";
import { PASSWORD_MIN_LENGTH, validatePassword } from "@/lib/password-policy";
import { IDLE_TIMEOUT_MS, IDLE_WARNING_MS, idleStateAt } from "@/lib/idle-timer";

describe("Politique de mot de passe", () => {
  it("exige au moins 12 caractères", () => {
    expect(PASSWORD_MIN_LENGTH).toBe(12);
    expect(validatePassword("abc12345")).toMatch(/12 caractères/);
  });

  it("exige au moins une lettre et un chiffre", () => {
    expect(validatePassword("123456789012")).toBe("Ajoutez au moins une lettre au mot de passe.");
    expect(validatePassword("abcdefghijkl")).toBe("Ajoutez au moins un chiffre au mot de passe.");
  });

  it("accepte un mot de passe conforme", () => {
    expect(validatePassword("nota2027secure")).toBeNull();
  });
});

describe("Déconnexion par inactivité", () => {
  const t0 = 1_000_000;

  it("reste active avant les 19 minutes", () => {
    expect(idleStateAt(t0 + 60_000, t0)).toEqual({ phase: "active" });
    expect(idleStateAt(t0 + IDLE_TIMEOUT_MS - IDLE_WARNING_MS - 1, t0)).toEqual({
      phase: "active",
    });
  });

  it("affiche l'alerte pendant la dernière minute", () => {
    expect(idleStateAt(t0 + IDLE_TIMEOUT_MS - IDLE_WARNING_MS, t0)).toEqual({
      phase: "warning",
      remainingMs: IDLE_WARNING_MS,
    });
    expect(idleStateAt(t0 + IDLE_TIMEOUT_MS - 20_000, t0)).toEqual({
      phase: "warning",
      remainingMs: 20_000,
    });
  });

  it("expire exactement à 20 minutes", () => {
    expect(idleStateAt(t0 + IDLE_TIMEOUT_MS, t0)).toEqual({ phase: "expired" });
    expect(idleStateAt(t0 + IDLE_TIMEOUT_MS + 300_000, t0)).toEqual({ phase: "expired" });
  });
});
