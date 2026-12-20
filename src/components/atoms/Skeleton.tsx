export function Skeleton({ className = '' }: { className?: string }) {
  return <span aria-hidden="true" className={`skeleton ${className}`} />;
}

export function SkeletonLines() {
  return (
    <div aria-hidden="true" className="space-y-2.5">
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-4/5" />
      <Skeleton className="h-3 w-1/2" />
    </div>
  );
}

export function PageSkeleton({ label = 'Memuat halaman', form = false }: { label?: string; form?: boolean }) {
  return (
    <div role="status" className={`mx-auto w-full px-5 py-10 sm:px-8 ${form ? 'max-w-2xl' : 'max-w-5xl'}`}>
      <span className="sr-only">{label}</span>
      <div className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 text-slate-300 sm:p-8">
        <Skeleton className="h-6 w-2/5" />
        {form ? (
          <>
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="ml-auto h-11 w-1/3" />
          </>
        ) : <SkeletonLines />}
      </div>
    </div>
  );
}
