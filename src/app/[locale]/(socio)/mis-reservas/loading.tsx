export default function MisReservasLoading() {
  return (
    <div
      className="space-y-6 pb-6 md:space-y-8 md:pb-8 max-w-xl md:max-w-2xl"
      aria-busy="true"
      aria-label="Cargando tu inicio"
    >
      <div className="flex items-start justify-between gap-3 animate-pulse">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="h-3 w-24 rounded bg-white/5" />
          <div className="h-7 w-48 rounded bg-white/5" />
          <div className="h-4 w-40 rounded bg-white/5" />
        </div>
        <div className="h-12 w-12 shrink-0 rounded-full bg-white/5" />
      </div>

      <div className="space-y-2 animate-pulse">
        <div className="h-3 w-28 rounded bg-white/5" />
        <div className="rounded-2xl bg-white/[0.04] ring-1 ring-white/10 px-4 py-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="h-5 w-40 rounded bg-white/5" />
              <div className="h-4 w-52 rounded bg-white/5" />
            </div>
            <div className="h-5 w-16 shrink-0 rounded-full bg-white/5" />
          </div>
          <div className="flex gap-2">
            <div className="h-11 w-28 rounded-lg bg-white/5" />
            <div className="h-11 w-24 rounded-lg bg-white/5" />
          </div>
        </div>
      </div>

      <div className="h-20 rounded-xl bg-white/[0.04] animate-pulse" />

      <div className="rounded-2xl border border-white/10 bg-card/40 px-4 py-4 animate-pulse">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-2">
            <div className="h-4 w-24 rounded bg-white/5" />
            <div className="h-3 w-32 rounded bg-white/5" />
          </div>
          <div className="h-4 w-4 shrink-0 rounded bg-white/5" />
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-card/40 px-4 py-4 animate-pulse">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-2">
            <div className="h-4 w-20 rounded bg-white/5" />
            <div className="h-3 w-36 rounded bg-white/5" />
          </div>
          <div className="h-4 w-4 shrink-0 rounded bg-white/5" />
        </div>
      </div>
    </div>
  );
}
