export default function Loading() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading">
      <div className="h-4 w-40 animate-pulse rounded bg-line" />
      <div className="h-9 w-80 max-w-full animate-pulse rounded bg-line" />
      <div className="mt-4 h-64 animate-pulse rounded-lg bg-paper" />
    </div>
  );
}
