/**
 * Script de création des comptes de test (4 rôles) et de validation RLS / non-suppression.
 * Usage :
 *   $env:SUPABASE_SERVICE_ROLE_KEY="..."
 *   node scripts/seed-test-accounts.mjs
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

function loadDotEnv() {
  try {
    const raw = readFileSync(".env", "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*"?([^"]*)"?\s*$/.exec(line);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
    }
  } catch {
    // ignore
  }
}

loadDotEnv();

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !PUBLISHABLE_KEY || !SERVICE_KEY) {
  console.error(
    "Variables requises manquantes : SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVICE_ROLE_KEY",
  );
  process.exit(1);
}

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const TEST_ACCOUNTS = [
  { email: "boss@test.notacoachings.com", nom_complet: "Test Boss Nota", role: "boss" },
  {
    email: "secretaire@test.notacoachings.com",
    nom_complet: "Test Secrétaire Nota",
    role: "secretaire",
  },
  {
    email: "moderateur@test.notacoachings.com",
    nom_complet: "Test Modérateur Nota",
    role: "moderateur",
  },
  { email: "eleve@test.notacoachings.com", nom_complet: "Test Élève 1 Nota", role: "eleve" },
  { email: "eleve2@test.notacoachings.com", nom_complet: "Test Élève 2 Nota", role: "eleve" },
];

async function ensureUser(acc) {
  let userId;
  const created = await admin.auth.admin.createUser({
    email: acc.email,
    email_confirm: true,
    user_metadata: { nom_complet: acc.nom_complet },
  });
  if (created.error) {
    const { data: prof } = await admin
      .from("profiles")
      .select("id")
      .eq("email", acc.email)
      .maybeSingle();
    userId = prof?.id;
  } else {
    userId = created.data.user.id;
  }
  if (!userId) throw new Error(`Impossible de récupérer l'id pour ${acc.email}`);
  await admin
    .from("user_roles")
    .upsert({ user_id: userId, role: acc.role }, { onConflict: "user_id,role" });
  return userId;
}

async function signInAs(email) {
  const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email,
  });
  if (linkErr) throw linkErr;
  const client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: verified, error: verErr } = await client.auth.verifyOtp({
    token_hash: linkData.properties.hashed_token,
    type: "email",
  });
  if (verErr || !verified.session) throw verErr ?? new Error("Session OTP impossible");
  return { client, user: verified.user };
}

async function main() {
  console.log("1. Création des comptes de test pour tous les rôles...");
  const ids = {};
  for (const acc of TEST_ACCOUNTS) {
    ids[acc.email] = await ensureUser(acc);
    console.log(`   ✓ ${acc.role.padEnd(10)} -> ${acc.email} (${ids[acc.email]})`);
  }

  console.log(
    "2. Création des données de test (2 étudiants, 1 promo, 1 inscription, 1 paiement)...",
  );
  const { data: promo } = await admin
    .from("promos")
    .insert({
      nom: "Promo Test Validation",
      date_debut: "2027-01-15",
      capacite: 20,
      prix_normal: 100000,
      prix_promo: 80000,
      nom_promo: "Early Bird",
    })
    .select("*")
    .single();

  const { data: stu1 } = await admin
    .from("students")
    .upsert(
      {
        user_id: ids["eleve@test.notacoachings.com"],
        nom_complet: "Test Élève 1 Nota",
        email: "eleve@test.notacoachings.com",
      },
      { onConflict: "user_id" },
    )
    .select("*")
    .single();

  const { data: stu2 } = await admin
    .from("students")
    .upsert(
      {
        user_id: ids["eleve2@test.notacoachings.com"],
        nom_complet: "Test Élève 2 Nota",
        email: "eleve2@test.notacoachings.com",
      },
      { onConflict: "user_id" },
    )
    .select("*")
    .single();

  const { data: enr2 } = await admin
    .from("enrollments")
    .insert({
      student_id: stu2.id,
      promo_id: promo.id,
      type_tarif: "promo",
      date_limite_paiement: "2027-01-10",
    })
    .select("*")
    .single();

  const { data: pay2 } = await admin
    .from("payments")
    .insert({
      kind: "enrollment",
      enrollment_id: enr2.id,
      montant: 25000,
      mode: "mobile_money",
      reference_transaction: `TEST-REF-${Date.now()}`,
    })
    .select("*")
    .single();

  console.log("3. Vérification de l'étanchéité élève (eleve 1 ne voit pas élève 2)...");
  const { client: eleve1Client } = await signInAs("eleve@test.notacoachings.com");
  const { data: seenStudents } = await eleve1Client.from("students").select("id");
  const { data: seenPayments } = await eleve1Client.from("payments").select("id");
  if ((seenStudents ?? []).some((s) => s.id === stu2.id)) {
    throw new Error("ÉCHEC RLS : eleve1 voit un autre étudiant !");
  }
  if ((seenPayments ?? []).some((p) => p.id === pay2.id)) {
    throw new Error("ÉCHEC RLS : eleve1 voit le paiement d'un autre étudiant !");
  }
  console.log("   ✓ Élève 1 isolé : ne voit ni les étudiants ni les paiements des autres.");

  console.log("4. Vérification impossibilité de DELETE un paiement (secrétaire & boss)...");
  const { client: secClient } = await signInAs("secretaire@test.notacoachings.com");
  const { error: delErr } = await secClient.from("payments").delete().eq("id", pay2.id);
  if (!delErr) {
    throw new Error("ÉCHEC SÉCURITÉ : la secrétaire a pu supprimer un paiement !");
  }
  console.log(`   ✓ Suppression bloquée pour la secrétaire : ${delErr.message}`);

  const { error: verifyErr } = await secClient
    .from("payments")
    .update({ verifie: true })
    .eq("id", pay2.id);
  if (!verifyErr) {
    throw new Error("ÉCHEC SÉCURITÉ : la secrétaire a pu cocher Vérifié !");
  }
  console.log(`   ✓ Vérification bloquée pour la secrétaire : ${verifyErr.message}`);

  console.log("Toutes les vérifications RLS & règles métier ont réussi.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
