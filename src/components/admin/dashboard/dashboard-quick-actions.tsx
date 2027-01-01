import { Link } from "@/i18n/routing";
import {
  CalendarPlus,
  CreditCard,
  UserPlus,
  Users,
  UserRoundSearch,
} from "lucide-react";
import type { FeatureKey } from "@/lib/entitlements/features";
import { canUseFeature } from "@/lib/entitlements/permissions";
import type { BoxEntitlements } from "@/lib/entitlements/types";
import { USUARIOS_DEEP_LINKS } from "@/lib/admin/usuarios-filters";

export function DashboardQuickActions({
  entitlements,
  labels,
}: {
  entitlements?: BoxEntitlements;
  labels: {
    newClass: string;
    newAthlete: string;
    newCoach: string;
    assignMembership: string;
    needsAttention: string;
  };
}) {
  const actions: {
    href: string;
    label: string;
    icon: typeof CalendarPlus;
    feature: FeatureKey | null;
  }[] = [
    {
      href: "/admin/clases",
      label: labels.newClass,
      icon: CalendarPlus,
      feature: "clases",
    },
    {
      href: USUARIOS_DEEP_LINKS.newAthlete,
      label: labels.newAthlete,
      icon: UserPlus,
      feature: "membresias",
    },
    {
      href: "/admin/coaches",
      label: labels.newCoach,
      icon: Users,
      feature: "membresias",
    },
    {
      href: USUARIOS_DEEP_LINKS.assignMembership,
      label: labels.assignMembership,
      icon: CreditCard,
      feature: "membresias",
    },
    {
      href: USUARIOS_DEEP_LINKS.needsAttention,
      label: labels.needsAttention,
      icon: UserRoundSearch,
      feature: null,
    },
  ];

  const visible = entitlements
    ? actions.filter(
        (action) =>
          action.feature == null ||
          canUseFeature(entitlements, action.feature)
      )
    : actions;

  if (visible.length === 0) return null;

  const hasOddMobileLast = visible.length % 2 === 1;

  return (
    <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2">
      {visible.map(({ href, label, icon: Icon }, index) => {
        const spanMobileFull = hasOddMobileLast && index === visible.length - 1;
        return (
          <Link
            key={label}
            href={href}
            className={`group flex min-h-12 items-center gap-2.5 rounded-2xl border px-3 py-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              spanMobileFull
                ? "col-span-2 lg:col-span-1 border-orange-500/25 bg-orange-500/[0.06] hover:bg-orange-500/12"
                : "border-white/10 bg-card/50 hover:border-orange-500/30 hover:bg-orange-500/[0.05]"
            }`}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-orange-500/15 text-orange-400 group-hover:bg-orange-500/25">
              <Icon className="h-4 w-4" aria-hidden />
            </div>
            <span className="min-w-0 truncate text-xs font-semibold leading-tight">
              {label}
            </span>
          </Link>
        );
      })}
    </div>
  );
}
