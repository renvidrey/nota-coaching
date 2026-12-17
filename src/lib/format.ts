export function formatXAF(n: number | null | undefined): string {
  const v = Math.round(n ?? 0);
  const s = Math.abs(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${v < 0 ? "-" : ""}${s} XAF`;
}

export function formatDate(d: string | null | undefined): string {
  if (!d) return "—";
  const [y, m, day] = d.slice(0, 10).split("-");
  return `${day}/${m}/${y}`;
}

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function addDaysISO(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function addYearISO(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(fromISO: string, toISO: string): number {
  return Math.round((Date.parse(`${toISO}T00:00:00Z`) - Date.parse(`${fromISO}T00:00:00Z`)) / 86400000);
}

export type MembershipStatus = "actif" | "a_renouveler" | "en_grace" | "a_retirer";

/** actif: fin > 30 jours ; à renouveler: fin dans 0–30 jours ; en grâce: fin dépassée de ≤ grâce ; à retirer: au-delà. */
export function membershipStatus(dateFin: string, today: string, graceDays: number): MembershipStatus {
  const d = daysBetween(today, dateFin);
  if (d > 30) return "actif";
  if (d >= 0) return "a_renouveler";
  if (-d <= graceDays) return "en_grace";
  return "a_retirer";
}

export const membershipLabels: Record<MembershipStatus, string> = {
  actif: "Actif",
  a_renouveler: "À renouveler",
  en_grace: "En grâce",
  a_retirer: "À retirer",
};

export const modeLabels: Record<string, string> = {
  orange_money: "Orange Money",
  mtn_money: "MTN Money",
  mobile_money: "Mobile Money",
  especes: "Espèces",
  virement: "Virement",
};

export const allowedPaymentModes = ["orange_money", "mtn_money"] as const;
export type PaymentMode = (typeof allowedPaymentModes)[number];

export function isAllowedPaymentMode(mode: string): mode is PaymentMode {
  return allowedPaymentModes.some((allowed) => allowed === mode);
}

export const enrollmentLabels: Record<string, string> = {
  soldee: "Soldée",
  reservee: "Réservée",
  expiree: "Expirée",
};

export function normalizePhone(t: string | null | undefined): string {
  return (t ?? "").replace(/[^\d+]/g, "");
}

/** Parse une date d'import : AAAA-MM-JJ, JJ/MM/AAAA ou numéro de série Excel. Renvoie null si invalide. */
export function parseImportDate(v: unknown): string | null {
  if (typeof v === "number" && Number.isFinite(v)) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  const s = String(v ?? "").trim();
  let y: number, m: number, d: number;
  let r = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (r) { y = +r[1]!; m = +r[2]!; d = +r[3]!; }
  else {
    r = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
    if (!r) return null;
    d = +r[1]!; m = +r[2]!; y = +r[3]!;
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}
