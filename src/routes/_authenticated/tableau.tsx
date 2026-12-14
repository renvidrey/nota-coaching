import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, StatCard, Empty } from "@/components/nota/ui";
import { formatXAF, formatDate } from "@/lib/format";
import { can } from "@/lib/session";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/tableau")({
  head: () => ({
    meta: [
      { title: "Tableau de bord — Nota Coachings" },
      { name: "description", content: "Chiffres clés des ventes." },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { session } = Route.useRouteContext();
  const isFinance = can.finance(session.roles);
  const { data: promos = [], isLoading } = useQuery({
    queryKey: ["promo_stats"],
    enabled: isFinance,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("promo_stats")
        .select("*")
        .order("date_debut", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  if (!isFinance) {
    return (
      <>
        <PageHeader title="Tableau de bord" />
        <Empty>Cet écran est réservé à la direction et au secrétariat.</Empty>
      </>
    );
  }
  const t = promos.reduce(
    (a, p) => ({
      soldees: a.soldees + (p.soldees ?? 0),
      reservees: a.reservees + (p.reservees ?? 0),
      encaisse: a.encaisse + (p.encaisse ?? 0),
      reste: a.reste + (p.reste_a_encaisser ?? 0),
    }),
    { soldees: 0, reservees: 0, encaisse: 0, reste: 0 },
  );
  return (
    <>
      <PageHeader
        title="Bonjour 👋"
        subtitle="Voici où en sont les ventes."
        action={
          can.boss(session.roles) ? (
            <Button asChild variant="outline" size="sm" className="md:hidden">
              <Link to="/equipe">Équipe</Link>
            </Button>
          ) : null
        }
      />
      <div className="grid grid-cols-2 gap-3">
        <StatCard label="Total encaissé" value={formatXAF(t.encaisse)} tone="primary" />
        <StatCard label="Reste à encaisser" value={formatXAF(t.reste)} tone="warning" />
        <StatCard label="Places soldées" value={t.soldees} tone="success" />
        <StatCard label="Places réservées" value={t.reservees} />
      </div>
      <h2 className="mb-3 mt-8 text-lg font-semibold">Par promo</h2>
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      ) : promos.length === 0 ? (
        <Empty>
          Aucune promo.{" "}
          <Link to="/promos" className="font-semibold text-primary">
            Créer la première
          </Link>
        </Empty>
      ) : (
        <div className="space-y-3">
          {promos.map((p) => (
            <div key={p.promo_id} className="rounded-2xl border bg-card p-4">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <div className="min-w-0">
                  <div className="truncate font-semibold">{p.nom}</div>
                  <div className="text-xs text-muted-foreground">
                    Début {formatDate(p.date_debut)}
                  </div>
                </div>
                <div className="text-right text-sm font-semibold">{formatXAF(p.encaisse)}</div>
              </div>
              <div className="mt-3 flex gap-4 text-xs text-muted-foreground">
                <span>
                  <b className="text-foreground">{p.soldees}</b> soldées
                </span>
                <span>
                  <b className="text-foreground">{p.reservees}</b> réservées
                </span>
                <span>
                  <b className="text-foreground">{p.restantes}</b> restantes
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
