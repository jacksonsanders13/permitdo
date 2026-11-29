// Static skeleton (no pulse: design.md keeps motion for user actions only).
export default function Loading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading">
      <div className="h-10 w-72 max-w-full rounded-lg bg-line" />
      <div className="h-64 rounded-2xl border border-line bg-surface" />
      <div className="h-40 rounded-2xl border border-line bg-surface" />
    </div>
  );
}
