export default function AssistantLoading() {
  return (
    <div className="flex h-[calc(100vh-8.5rem)] gap-4">
      <div className="hidden w-64 animate-pulse rounded-xl bg-muted lg:block" />
      <div className="flex-1 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
