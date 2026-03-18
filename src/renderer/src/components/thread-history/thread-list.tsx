"use client";

/**
 * thread-list.tsx
 *
 * Renders threads grouped into Today / Yesterday / Last 7 days / Older
 * with a skeleton loader while fetching.
 * Mirrors chat-langchain's ThreadsList component.
 */

import { Skeleton } from "@/components/ui/skeleton";
import { ThreadItem } from "./thread-item";
import { prettifyDateLabel, type GroupedThreads } from "./utils";

// ── Skeleton ──────────────────────────────────────────────────────────────────

function ThreadListSkeleton() {
  return (
    <div className="flex flex-col gap-1 px-2 pt-3">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex h-9 items-center px-3">
          <Skeleton className="h-4 w-full" />
        </div>
      ))}
    </div>
  );
}

// ── Thread list ───────────────────────────────────────────────────────────────

interface ThreadsListProps {
  groupedThreads: GroupedThreads;
  isLoading: boolean;
}

export function ThreadsList({ groupedThreads, isLoading }: ThreadsListProps) {
  if (isLoading) return <ThreadListSkeleton />;

  const hasAny = Object.values(groupedThreads).some((g) => g.length > 0);

  if (!hasAny) {
    return (
      <p className="px-4 py-6 text-center text-sm text-muted-foreground">
        No conversations yet
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4 px-2 pt-3">
      {(
        Object.entries(groupedThreads) as Array<
          [keyof GroupedThreads, GroupedThreads[keyof GroupedThreads]]
        >
      ).map(([group, threads]) =>
        threads.length > 0 ? (
          <div key={group}>
            <h3 className="mb-1 pl-3 text-xs font-medium text-muted-foreground">
              {prettifyDateLabel(group)}
            </h3>
            <div className="flex flex-col gap-0.5">
              {threads.map((t) => (
                <ThreadItem key={t.id} {...t} />
              ))}
            </div>
          </div>
        ) : null,
      )}
    </div>
  );
}
