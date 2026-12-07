"use client";

import { useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";

import { cn } from "@/lib/utils";

export type ClubSwitcherItem = {
  slug: string;
  name: string;
  href: string;
};

export function ClubSwitcher({
  currentSlug,
  clubs,
}: {
  currentSlug: string;
  clubs: ClubSwitcherItem[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [selectedSlug, setSelectedSlug] = useOptimistic(currentSlug);

  if (clubs.length <= 1) {
    const only = clubs[0];
    return (
      <span className="truncate text-sm text-muted-foreground">
        / {only?.name ?? currentSlug}
      </span>
    );
  }

  const pendingClub = isPending
    ? clubs.find((club) => club.slug === selectedSlug)
    : undefined;

  return (
    <>
      <label className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
        <span>/</span>
        <select
          className={cn(
            "max-w-[14rem] truncate rounded-md border-0 bg-transparent py-1 pr-6 font-medium text-foreground outline-none",
            "focus-visible:ring-2 focus-visible:ring-ring/50",
            "disabled:opacity-70",
          )}
          value={selectedSlug}
          disabled={isPending}
          aria-label="Cambiar de club"
          onChange={(event) => {
            const next = clubs.find((club) => club.slug === event.target.value);
            if (!next || next.slug === currentSlug) return;
            startTransition(() => {
              setSelectedSlug(next.slug);
              router.push(next.href);
            });
          }}
        >
          {clubs.map((club) => (
            <option key={club.slug} value={club.slug}>
              {club.name}
            </option>
          ))}
        </select>
        {isPending ? (
          <LoaderCircle className="size-4 shrink-0 animate-spin" aria-hidden />
        ) : null}
      </label>

      {pendingClub ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 grid place-items-center bg-background/70 px-4 backdrop-blur-sm"
        >
          <div className="flex w-full max-w-xs flex-col items-center gap-3 rounded-xl border bg-background p-6 text-center shadow-lg">
            <span className="grid size-11 place-items-center rounded-xl bg-muted">
              <LoaderCircle className="size-5 animate-spin" />
            </span>
            <p className="font-medium text-foreground">
              Abriendo {pendingClub.name}…
            </p>
            <p className="text-sm text-muted-foreground">
              Estamos cargando la información del club. Esto puede tardar unos
              segundos.
            </p>
          </div>
        </div>
      ) : null}
    </>
  );
}
