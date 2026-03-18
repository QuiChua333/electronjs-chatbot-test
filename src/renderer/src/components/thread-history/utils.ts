/**
 * utils.ts — Thread History helpers
 *
 * Mirrors chat-langchain's thread-history/utils.ts:
 *   - convertThreadToProps  → map BackendThread → ThreadItemProps
 *   - groupThreads          → bucket into Today / Yesterday / Last 7 days / Older
 *   - prettifyDateLabel     → human-readable group label
 *
 * Intentionally no date-fns dependency — uses vanilla Date arithmetic.
 */

import type { BackendThread } from "@/lib/types/chat";

// ── Props passed to each thread item component ────────────────────────────────

export interface ThreadItemProps {
  id: string;
  label: string;
  createdAt: Date;
  isActive: boolean;
  onClick: () => void;
  onDelete: () => Promise<void>;
  onRename: (title: string) => Promise<void>;
  onArchive: () => Promise<void>;
}

// ── Date helpers ──────────────────────────────────────────────────────────────

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function isToday(date: Date): boolean {
  return startOfDay(date).getTime() === startOfDay(new Date()).getTime();
}

function isYesterday(date: Date): boolean {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return startOfDay(date).getTime() === startOfDay(yesterday).getTime();
}

function isWithinLastSevenDays(date: Date): boolean {
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  sevenDaysAgo.setHours(0, 0, 0, 0);
  return date >= sevenDaysAgo && !isToday(date) && !isYesterday(date);
}

// ── Converter ─────────────────────────────────────────────────────────────────

export function convertThreadToProps(
  thread: BackendThread,
  currentThreadId: string,
  handlers: {
    switchThread: (id: string) => Promise<void>;
    deleteThread: (id: string) => Promise<void>;
    renameThread: (id: string, title: string) => Promise<void>;
    archiveThread: (id: string) => Promise<void>;
  },
): ThreadItemProps {
  return {
    id: thread.id,
    label: thread.title ?? "New Chat",
    createdAt: new Date(thread.createdAt),
    isActive: thread.id === currentThreadId,
    onClick: () => handlers.switchThread(thread.id),
    onDelete: () => handlers.deleteThread(thread.id),
    onRename: (title) => handlers.renameThread(thread.id, title),
    onArchive: () => handlers.archiveThread(thread.id),
  };
}

// ── Grouper ───────────────────────────────────────────────────────────────────

export interface GroupedThreads {
  today: ThreadItemProps[];
  yesterday: ThreadItemProps[];
  lastSevenDays: ThreadItemProps[];
  older: ThreadItemProps[];
}

export function groupThreads(
  threads: BackendThread[],
  currentThreadId: string,
  handlers: {
    switchThread: (id: string) => Promise<void>;
    deleteThread: (id: string) => Promise<void>;
    renameThread: (id: string, title: string) => Promise<void>;
    archiveThread: (id: string) => Promise<void>;
  },
): GroupedThreads {
  const toProps = (t: BackendThread) =>
    convertThreadToProps(t, currentThreadId, handlers);

  // Newest first across all groups
  const sorted = [...threads].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  return {
    today: sorted.filter((t) => isToday(new Date(t.createdAt))).map(toProps),
    yesterday: sorted
      .filter((t) => isYesterday(new Date(t.createdAt)))
      .map(toProps),
    lastSevenDays: sorted
      .filter((t) => isWithinLastSevenDays(new Date(t.createdAt)))
      .map(toProps),
    older: sorted
      .filter((t) => {
        const d = new Date(t.createdAt);
        return !isToday(d) && !isYesterday(d) && !isWithinLastSevenDays(d);
      })
      .map(toProps),
  };
}

// ── Label ─────────────────────────────────────────────────────────────────────

export function prettifyDateLabel(group: string): string {
  switch (group) {
    case "today":
      return "Today";
    case "yesterday":
      return "Yesterday";
    case "lastSevenDays":
      return "Last 7 days";
    case "older":
      return "Older";
    default:
      return group;
  }
}
