"use client";

/**
 * ChatContext.tsx
 *
 * Thin context layer on top of the Zustand store.
 * Pattern mirrors chat-langchain's GraphContext.tsx:
 *   threadsData → thread list + management actions
 *   graphData   → current chat state (isRunning, messages)
 *
 * Components consume this via useChatContext() instead of
 * calling useChatStore() directly, keeping UI decoupled from
 * the store implementation.
 */

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useShallow } from "zustand/shallow";
import { useChatStore } from "@/lib/store/chat-store";
import type { BackendThread, HitlInterrupt } from "@/lib/types/chat";
import type { ThreadMessageLike } from "@assistant-ui/react";

// ── Public shapes ─────────────────────────────────────────────────────────────

export interface ThreadsData {
  threads: BackendThread[];
  currentThreadId: string;
  isLoadingThreads: boolean;
  createThread: () => Promise<void>;
  switchThread: (threadId: string) => Promise<void>;
  deleteThread: (threadId: string) => Promise<void>;
  renameThread: (threadId: string, title: string) => Promise<void>;
  archiveThread: (threadId: string) => Promise<void>;
  unarchiveThread: (threadId: string) => Promise<void>;
}

export interface GraphData {
  isRunning: boolean;
  messages: ThreadMessageLike[];
  pendingInterrupt: HitlInterrupt | undefined;
  resolveInterrupt: (
    threadId: string,
    decisionType: "accept" | "reject",
  ) => Promise<void>;
  dismissInterrupt: (threadId: string) => void;
}

interface ChatContextType {
  threadsData: ThreadsData;
  graphData: GraphData;
}

// ── Context ───────────────────────────────────────────────────────────────────

const ChatContext = createContext<ChatContextType | undefined>(undefined);

// ── Provider ──────────────────────────────────────────────────────────────────

export function ChatProvider({ children }: { children: ReactNode }) {
  const {
    threads,
    currentThreadId,
    isLoadingThreads,
    messagesByThread,
    isRunning,
    pendingInterruptByThread,
    createThread,
    switchThread,
    deleteThread,
    renameThread,
    archiveThread,
    unarchiveThread,
    resolveInterrupt,
    dismissInterrupt,
  } = useChatStore(
    useShallow((s) => ({
      threads: s.threads,
      currentThreadId: s.currentThreadId,
      isLoadingThreads: s.isLoadingThreads,
      messagesByThread: s.messagesByThread,
      isRunning: s.isRunning,
      pendingInterruptByThread: s.pendingInterruptByThread,
      createThread: s.createThread,
      switchThread: s.switchThread,
      deleteThread: s.deleteThread,
      renameThread: s.renameThread,
      archiveThread: s.archiveThread,
      unarchiveThread: s.unarchiveThread,
      resolveInterrupt: s.resolveInterrupt,
      dismissInterrupt: s.dismissInterrupt,
    })),
  );

  const messages: ThreadMessageLike[] = messagesByThread[currentThreadId] ?? [];
  const pendingInterrupt = pendingInterruptByThread[currentThreadId];

  const contextValue = useMemo<ChatContextType>(
    () => ({
      threadsData: {
        threads,
        currentThreadId,
        isLoadingThreads,
        createThread,
        switchThread,
        deleteThread,
        renameThread,
        archiveThread,
        unarchiveThread,
      },
      graphData: {
        isRunning,
        messages,
        pendingInterrupt,
        resolveInterrupt,
        dismissInterrupt,
      },
    }),
    [
      threads,
      currentThreadId,
      isLoadingThreads,
      isRunning,
      messages,
      pendingInterrupt,
      createThread,
      switchThread,
      deleteThread,
      renameThread,
      archiveThread,
      unarchiveThread,
      resolveInterrupt,
      dismissInterrupt,
    ],
  );

  return (
    <ChatContext.Provider value={contextValue}>{children}</ChatContext.Provider>
  );
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useChatContext() {
  const ctx = useContext(ChatContext);
  if (!ctx)
    throw new Error("useChatContext must be used within <ChatProvider>");
  return ctx;
}
