"use client";

/**
 * index.tsx — Thread History sidebar
 *
 * - Desktop (md+): fixed left panel
 * - Mobile: Sheet drawer triggered by History icon
 * Mirrors chat-langchain's ThreadHistoryComponent.
 */

import React, { useMemo } from "react";
import { SquarePen, History } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { useChatContext } from "@/contexts/ChatContext";
import { groupThreads } from "./utils";
import { ThreadsList } from "./thread-list";

function ThreadHistoryPanel() {
  const { threadsData } = useChatContext();
  const {
    threads,
    currentThreadId,
    isLoadingThreads,
    createThread,
    switchThread,
    deleteThread,
    renameThread,
    archiveThread,
  } = threadsData;

  // Only show non-archived threads in the sidebar
  const regularThreads = useMemo(
    () => threads.filter((t) => t.status !== "archived"),
    [threads],
  );

  const groupedThreads = useMemo(
    () =>
      groupThreads(regularThreads, currentThreadId, {
        switchThread,
        deleteThread,
        renameThread,
        archiveThread,
      }),
    [
      regularThreads,
      currentThreadId,
      switchThread,
      deleteThread,
      renameThread,
      archiveThread,
    ],
  );

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b px-4 py-3">
        <p className="text-sm font-semibold">Chat History</p>
        <button
          title="New chat"
          onClick={createThread}
          className="rounded p-1 text-muted-foreground transition-colors hover:text-foreground"
        >
          <SquarePen className="size-4" />
        </button>
      </div>

      {/* Thread list */}
      <div className="flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-muted scrollbar-track-transparent">
        <ThreadsList
          groupedThreads={groupedThreads}
          isLoading={isLoadingThreads && regularThreads.length === 0}
        />
      </div>
    </div>
  );
}

function ThreadHistoryComponent() {
  const { threadsData } = useChatContext();

  return (
    <>
      {/* ── Desktop: fixed left panel ────────────────────────────────── */}
      <div className="hidden w-[260px] shrink-0 border-r md:flex md:flex-col">
        <ThreadHistoryPanel />
      </div>

      {/* ── Mobile: Sheet drawer ─────────────────────────────────────── */}
      <div className="absolute left-2 top-2 z-10 flex items-center gap-2 md:hidden">
        <Sheet>
          <SheetTrigger asChild>
            <button
              title="Chat history"
              className="rounded p-2 text-muted-foreground hover:text-foreground"
            >
              <History className="size-5" />
            </button>
          </SheetTrigger>
          <SheetContent side="left" className="w-[260px] p-0">
            <ThreadHistoryPanel />
          </SheetContent>
        </Sheet>

        <button
          title="New chat"
          onClick={threadsData.createThread}
          className="rounded p-2 text-muted-foreground hover:text-foreground"
        >
          <SquarePen className="size-5" />
        </button>
      </div>
    </>
  );
}

export const ThreadHistory = React.memo(ThreadHistoryComponent);
