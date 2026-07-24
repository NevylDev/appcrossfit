export function DashboardWeeklyReportSkeleton() {
  return (
    <div
      className="rounded-xl border border-white/10 bg-white/[0.02] px-4 py-4 sm:px-5 sm:py-5 animate-pulse space-y-4"
      aria-busy="true"
      aria-label="Cargando reporte semanal"
    >
      <div className="space-y-2">
        <div className="h-4 w-40 rounded bg-white/5" />
        <div className="h-3 w-full max-w-xl rounded bg-white/5" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
        <div className="h-10 rounded-lg bg-white/5" />
        <div className="h-10 rounded-lg bg-white/5" />
      </div>
    </div>
  );
}
