import type { ComponentType } from "react";
import {
  CalendarClock,
  GraduationCap,
  LayoutDashboard,
  ShieldCheck,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import { can, type AppRole } from "@/lib/session";

export type NavItem = {
  to:
    | "/tableau"
    | "/promos"
    | "/etudiants"
    | "/paiements"
    | "/abonnements"
    | "/mon-espace"
    | "/equipe";
  label: string;
  icon: ComponentType<{ className?: string }>;
};

export function navFor(roles: AppRole[]): NavItem[] {
  if (!can.staff(roles)) return [{ to: "/mon-espace", label: "Mon espace", icon: UserRound }];
  const items: NavItem[] = [];
  if (can.finance(roles)) items.push({ to: "/tableau", label: "Accueil", icon: LayoutDashboard });
  items.push({ to: "/promos", label: "Promos", icon: GraduationCap });
  items.push({ to: "/etudiants", label: "Étudiants", icon: Users });
  if (can.finance(roles)) items.push({ to: "/paiements", label: "Paiements", icon: Wallet });
  if (can.finance(roles))
    items.push({ to: "/abonnements", label: "Relances", icon: CalendarClock });
  if (can.boss(roles)) items.push({ to: "/equipe", label: "Équipe", icon: ShieldCheck });
  return items;
}
