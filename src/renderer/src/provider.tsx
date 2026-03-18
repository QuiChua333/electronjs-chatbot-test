"use client";

/**
 * provider.tsx
 *
 * Thin bridge that wires the Zustand chat store into
 * assistant-ui's ExternalStoreRuntime + AssistantRuntimeProvider.
 *
 * Place this as the outermost wrapper in your component tree.
 */

import { useEffect, useCallback, useMemo, type ReactNode } from "react";
import {
  AssistantRuntimeProvider,
  useExternalStoreRuntime,
  type AppendMessage,
  type ThreadMessageLike,
} from "@assistant-ui/react";
import { useShallow } from "zustand/shallow";
import { useChatStore } from "@/lib/store/chat-store";

// ─── Provider ──────────────────────────────────────────────────────────────────

export function ChatRuntimeProvider({ children }: { children: ReactNode }) {
  const {
    // state
    threads,
    currentThreadId,
    messagesByThread,
    isRunning,
    // actions
    loadThreads,
    createThread,
    switchThread,
    deleteThread,
    renameThread,
    archiveThread,
    unarchiveThread,
    setMessagesForThread,
    sendMessage,
    editMessage,
    reloadMessage,
    cancelMessage,
  } = useChatStore(
    useShallow((s) => ({
      threads: s.threads,
      currentThreadId: s.currentThreadId,
      messagesByThread: s.messagesByThread,
      isRunning: s.isRunning,
      loadThreads: s.loadThreads,
      createThread: s.createThread,
      switchThread: s.switchThread,
      deleteThread: s.deleteThread,
      renameThread: s.renameThread,
      archiveThread: s.archiveThread,
      unarchiveThread: s.unarchiveThread,
      setMessagesForThread: s.setMessagesForThread,
      sendMessage: s.sendMessage,
      editMessage: s.editMessage,
      reloadMessage: s.reloadMessage,
      cancelMessage: s.cancelMessage,
    })),
  );

  // ── Load threads on mount ────────────────────────────────────────────────────
  useEffect(() => {
    loadThreads();
  }, [loadThreads]);

  // ── Derived values ───────────────────────────────────────────────────────────
  const messages: ThreadMessageLike[] = messagesByThread[currentThreadId] ?? [];

  const regularThreads = useMemo(
    () => threads.filter((t) => t.status !== "archived"),
    [threads],
  );

  const archivedThreads = useMemo(
    () => threads.filter((t) => t.status === "archived"),
    [threads],
  );

  // ── Stable callbacks ─────────────────────────────────────────────────────────
  const onNew = useCallback(
    (msg: AppendMessage) => sendMessage(msg),
    [sendMessage],
  );

  const onEdit = useCallback(
    (msg: AppendMessage) => editMessage(msg),
    [editMessage],
  );

  const onReload = useCallback(
    (parentId: string | null) => reloadMessage(parentId),
    [reloadMessage],
  );

  const onCancel = useCallback(async () => {
    cancelMessage();
  }, [cancelMessage]);

  const setMessages = useCallback(
    (msgs: readonly ThreadMessageLike[]) =>
      setMessagesForThread(currentThreadId, [...msgs]),
    [currentThreadId, setMessagesForThread],
  );

  // ── Thread list adapter ──────────────────────────────────────────────────────
  const threadListAdapter = useMemo(
    () => ({
      threadId: currentThreadId,

      threads: regularThreads.map((t) => ({
        id: t.id,
        title: t.title ?? undefined,
        status: "regular" as const,
      })),

      archivedThreads: archivedThreads.map((t) => ({
        id: t.id,
        title: t.title ?? undefined,
        status: "archived" as const,
      })),

      onSwitchToNewThread: createThread,
      onSwitchToThread: switchThread,
      onRename: renameThread,
      onArchive: archiveThread,
      onUnarchive: unarchiveThread,
      onDelete: deleteThread,
    }),
    [
      currentThreadId,
      regularThreads,
      archivedThreads,
      createThread,
      switchThread,
      renameThread,
      archiveThread,
      unarchiveThread,
      deleteThread,
    ],
  );

  // ── Runtime ──────────────────────────────────────────────────────────────────
  const runtime = useExternalStoreRuntime({
    isRunning,
    messages,
    setMessages, // enables branch switching
    convertMessage: (msg) => msg, // already ThreadMessageLike — pass-through
    onNew, // required
    onEdit, // enables "edit & regenerate"
    onReload, // enables "regenerate" button
    onCancel, // enables cancel button
    adapters: {
      threadList: threadListAdapter,
    },
  });

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      {children}
    </AssistantRuntimeProvider>
  );
}
