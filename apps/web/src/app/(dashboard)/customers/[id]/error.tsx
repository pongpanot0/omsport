'use client';

export default function CustomerDetailError({
  error,
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-6">
      <h2 className="font-semibold text-destructive">
        Failed to load customer
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">{error.message}</p>
      <button className="mt-4 text-sm underline" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
