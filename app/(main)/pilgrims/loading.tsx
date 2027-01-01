import { useDataLabel } from "@/lib/i18n/use-data-label";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function PilgrimsLoading() {
  const say = useDataLabel();
  return (
    <div
      className="mx-auto flex w-full flex-col gap-8 pb-10"
      role="status"
      aria-label={say("Loading pilgrims")}
    >
      <div className="flex items-end justify-between gap-5">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-8 w-52" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <Skeleton className="h-9 w-40" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} className="gap-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-8 w-16" />
            <Skeleton className="h-3 w-32" />
          </Card>
        ))}
      </div>

      <Skeleton className="h-9 w-full max-w-xl" />

      <Card>
        <Skeleton className="h-9 w-full max-w-md" />
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </Card>
    </div>
  );
}
