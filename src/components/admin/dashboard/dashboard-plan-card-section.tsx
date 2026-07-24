import { toSubscriptionSummary } from "@/lib/queries/subscriptions";
import { CurrentPlanCard } from "@/components/plans/current-plan-card";
import type { BoxEntitlements } from "@/lib/entitlements/types";

export function DashboardPlanCardSection({
  entitlements,
  labels,
}: {
  entitlements: BoxEntitlements;
  labels: {
    currentPlan: string;
    promotionalActive: string;
    formatDaysRemainingUrgent: (days: number) => string;
    promotionalEnded: string;
    fullAccess: string;
    perMonth: string;
    activeAthletes: string;
    limitsStart: string;
    limitsPro: string;
    limitsElite: string;
    daysLabel: string;
  };
}) {
  const subscription = toSubscriptionSummary(entitlements);

  return (
    <CurrentPlanCard subscription={subscription} labels={labels} />
  );
}
