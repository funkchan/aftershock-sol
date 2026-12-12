export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading market observatory" className="min-h-screen bg-canvas text-muted">
      <div className="h-[68px] border-b border-edge" />
      <main className="mx-auto max-w-[1512px] px-5 pt-12 sm:px-9 lg:px-14">
        <div className="h-4 w-48 animate-pulse bg-edge" />
        <div className="mt-4 h-12 max-w-xl animate-pulse bg-edge" />
        <div className="mt-3 h-5 max-w-lg animate-pulse bg-edge" />
        <div className="mt-9 h-20 animate-pulse border border-edge bg-panel" />
        <div className="mt-5 h-[630px] animate-pulse border border-edge bg-panel" />
        <div className="mt-5 h-[560px] animate-pulse border border-edge bg-panel" />
      </main>
    </div>
  );
}
