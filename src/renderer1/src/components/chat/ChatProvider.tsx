/**
 * ChatProvider.tsx — Bridges Zustand chat store → assistant-ui ExternalStoreRuntime
 */

import { useEffect, useCallback, useMemo, type ReactNode } from 'react'
import {
  AssistantRuntimeProvider,
  useExternalStoreRuntime,
  type AppendMessage,
  type ThreadMessageLike
} from '@assistant-ui/react'
import { useChatStore } from '@renderer/store/chat-store'

export function ChatProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const threads = useChatStore((s) => s.threads)
  const currentThreadId = useChatStore((s) => s.currentThreadId)
  const messagesByThread = useChatStore((s) => s.messagesByThread)
  const isRunning = useChatStore((s) => s.isRunning)
  const loadThreads = useChatStore((s) => s.loadThreads)
  const createThread = useChatStore((s) => s.createThread)
  const switchThread = useChatStore((s) => s.switchThread)
  const deleteThread = useChatStore((s) => s.deleteThread)
  const renameThread = useChatStore((s) => s.renameThread)
  const setMessagesForThread = useChatStore((s) => s.setMessagesForThread)
  const sendMessage = useChatStore((s) => s.sendMessage)
  const editMessage = useChatStore((s) => s.editMessage)
  const reloadMessage = useChatStore((s) => s.reloadMessage)
  const cancelMessage = useChatStore((s) => s.cancelMessage)

  // Load threads from backend on mount
  useEffect(() => {
    loadThreads()
  }, [loadThreads])

  const messages: ThreadMessageLike[] = messagesByThread[currentThreadId] ?? []

  const onNew = useCallback((msg: AppendMessage) => sendMessage(msg), [sendMessage])
  const onEdit = useCallback((msg: AppendMessage) => editMessage(msg), [editMessage])
  const onReload = useCallback(
    (parentId: string | null) => reloadMessage(parentId),
    [reloadMessage]
  )
  const onCancel = useCallback(async () => cancelMessage(), [cancelMessage])

  const setMessages = useCallback(
    (msgs: readonly ThreadMessageLike[]) => setMessagesForThread(currentThreadId, [...msgs]),
    [currentThreadId, setMessagesForThread]
  )

  const threadListAdapter = useMemo(
    () => ({
      threadId: currentThreadId,
      threads: threads.map((t) => ({
        id: t.id,
        title: t.title ?? undefined,
        status: 'regular' as const
      })),
      archivedThreads: [],
      onSwitchToNewThread: createThread,
      onSwitchToThread: switchThread,
      onRename: renameThread,
      onDelete: deleteThread
    }),
    [currentThreadId, threads, createThread, switchThread, renameThread, deleteThread]
  )

  const runtime = useExternalStoreRuntime({
    isRunning,
    messages,
    setMessages,
    convertMessage: (msg) => msg,
    onNew,
    onEdit,
    onReload,
    onCancel,
    adapters: { threadList: threadListAdapter }
  })

  return <AssistantRuntimeProvider runtime={runtime}>{children}</AssistantRuntimeProvider>
}
