import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { MessageCircle, RefreshCw, Search, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Empty, PageHeader, Pill, StatCard } from "@/components/nota/ui";
import { PaymentModal } from "@/components/nota/PaymentModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  daysBetween,
  formatDate,
  formatXAF,
  membershipLabels,
  membershipStatus,
  todayISO,
  type MembershipStatus,
} from "@/lib/format";
import { can } from "@/lib/session";

export const Route = createFileRoute("/_authenticated/abonnements")({
  head: () => ({
    meta: [
      { title: "Abonnements à relancer — Nota Coachings" },
      { name: "description", content: "Suivi des abonnements expirant à J-30 ou en grâce." },
    ],
  }),
  component: MembershipsPage,
});

type FilterKey = "relances" | "a_renouveler" | "en_grace" | "a_retirer" | "tous";

function MembershipsPage() {
  const { session } = Route.useRouteContext();
  const isFinance = can.finance(session.roles);

  const [filter, setFilter] = useState<FilterKey>("relances");
  const [q, setQ] = useState("");
  const [renewTarget, setRenewTarget] = useState<{
    studentId: string;
    membershipId: string;
  } | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["memberships"],
    enabled: isFinance,
    queryFn: async () => {
      const [memRes, stuRes, setRes] = await Promise.all([
        supabase.from("memberships").select("*").order("date_fin", { ascending: true }),
        supabase.from("students").select("id, nom_complet, email, telephone"),
        supabase.from("settings").select("*").eq("id", 1).maybeSingle(),
      ]);
      if (memRes.error) throw memRes.error;
      if (stuRes.error) throw stuRes.error;
      if (setRes.error) throw setRes.error;
      return {
        memberships: memRes.data ?? [],
        students: stuRes.data ?? [],
        settings: setRes.data ?? { id: 1, prix_renouvellement: 25000, duree_grace_jours: 7 },
      };
    },
  });

  const today = todayISO();
  const graceDays = data?.settings.duree_grace_jours ?? 7;
  const prixRenouvellement = data?.settings.prix_renouvellement ?? 25000;

  const items = useMemo(() => {
    if (!data) return [];
    const stuMap = new Map(data.students.map((s) => [s.id, s]));
    return data.memberships.map((m) => {
      const stu = stuMap.get(m.student_id);
      const status = membershipStatus(m.date_fin, today, graceDays);
      const diff = daysBetween(today, m.date_fin);
      return {
        ...m,
        studentName: stu?.nom_complet ?? "Étudiant",
        studentEmail: stu?.email ?? null,
        studentPhone: stu?.telephone ?? null,
        status,
        diffDays: diff,
      };
    });
  }, [data, today, graceDays]);

  const counts = useMemo(() => {
    const c: Record<MembershipStatus, number> = {
      actif: 0,
      a_renouveler: 0,
      en_grace: 0,
      a_retirer: 0,
    };
    for (const item of items) c[item.status] += 1;
    return c;
  }, [items]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === "relances" && item.status === "actif") return false;
      if (filter !== "relances" && filter !== "tous" && item.status !== filter) return false;
      if (!needle) return true;
      return [item.studentName, item.studentEmail, item.studentPhone].some((v) =>
        (v ?? "").toLowerCase().includes(needle),
      );
    });
  }, [items, filter, q]);

  if (!isFinance) {
    return (
      <>
        <PageHeader title="Abonnements à relancer" />
        <Empty>Cet écran est réservé à la direction et au secrétariat.</Empty>
      </>
    );
  }

  const tabs: { key: FilterKey; label: string }[] = [
    {
      key: "relances",
      label: `À relancer (${counts.a_renouveler + counts.en_grace + counts.a_retirer})`,
    },
    { key: "a_renouveler", label: `J-30 (${counts.a_renouveler})` },
    { key: "en_grace", label: `En grâce (${counts.en_grace})` },
    { key: "a_retirer", label: `À retirer (${counts.a_retirer})` },
    { key: "tous", label: `Tous (${items.length})` },
  ];

  function whatsappUrl(phone: string, name: string, dateFin: string) {
    const digits = phone.replace(/[^\d]/g, "");
    const msg = encodeURIComponent(
      `Bonjour ${name}, votre abonnement annuel Nota Coachings arrive à échéance le ${formatDate(dateFin)}. Vous pouvez le renouveler pour 1 an au tarif de ${formatXAF(prixRenouvellement)}.`,
    );
    return `https://wa.me/${digits}?text=${msg}`;
  }

  function delayBadge(diffDays: number, status: MembershipStatus): string {
    if (status === "actif") return `Dans ${diffDays} j`;
    if (diffDays === 0) return "Expire aujourd'hui";
    if (diffDays > 0) return `J-${diffDays}`;
    return `Expiré depuis ${Math.abs(diffDays)} j`;
  }

  return (
    <>
      <PageHeader
        title="Relances"
        subtitle={`Renouvellement ${formatXAF(prixRenouvellement)} · grâce ${graceDays} j`}
        action={
          <Button asChild variant="outline" size="sm" className="h-10">
            <Link to="/import">
              <Upload className="size-4" /> Importer
            </Link>
          </Button>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3">
        <StatCard
          label="À renouveler (J-30)"
          value={counts.a_renouveler}
          tone={counts.a_renouveler > 0 ? "warning" : "default"}
        />
        <StatCard
          label={`En grâce / À retirer`}
          value={counts.en_grace + counts.a_retirer}
          tone={counts.en_grace + counts.a_retirer > 0 ? "warning" : "default"}
        />
      </div>

      <div className="relative mb-3">
        <Search className="absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="h-12 pl-11 text-base"
          placeholder="Rechercher un membre"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setFilter(t.key)}
            className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
              filter === t.key
                ? "bg-primary text-primary-foreground"
                : "border bg-card text-muted-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      ) : filtered.length === 0 ? (
        <Empty>Aucun abonnement dans cette catégorie.</Empty>
      ) : (
        <div className="space-y-3">
          {filtered.map((m) => (
            <div key={m.id} className="space-y-3 rounded-2xl border bg-card p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link
                    to="/etudiants/$id"
                    params={{ id: m.student_id }}
                    className="block truncate font-semibold hover:underline"
                  >
                    {m.studentName}
                  </Link>
                  <div className="text-xs text-muted-foreground">
                    {m.origine === "livre" ? "Livre" : "Programme"} · Fin le{" "}
                    <b className="text-foreground">{formatDate(m.date_fin)}</b> (
                    {delayBadge(m.diffDays, m.status)})
                  </div>
                </div>
                <Pill kind={m.status}>{membershipLabels[m.status]}</Pill>
              </div>

              <div className="flex gap-2">
                <Button
                  size="sm"
                  className="h-10 flex-1"
                  onClick={() => setRenewTarget({ studentId: m.student_id, membershipId: m.id })}
                >
                  <RefreshCw className="size-4" /> Renouveler (+1 an)
                </Button>
                {m.studentPhone && (
                  <Button asChild size="sm" variant="outline" className="h-10">
                    <a
                      href={whatsappUrl(m.studentPhone, m.studentName, m.date_fin)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <MessageCircle className="size-4" /> Relancer
                    </a>
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <PaymentModal
        open={!!renewTarget}
        onOpenChange={(o) => !o && setRenewTarget(null)}
        defaultKind="membership"
        defaultStudentId={renewTarget?.studentId}
        defaultMembershipId={renewTarget?.membershipId}
      />
    </>
  );
}
