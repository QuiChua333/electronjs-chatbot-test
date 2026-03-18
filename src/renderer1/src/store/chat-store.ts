/**
 * chat-store.ts — Zustand store for chat threads + messages
 *
 * Connects to the backend API via IPC (window.api.chat).
 * Bridges into assistant-ui via ChatProvider (ExternalStoreRuntime).
 */

import { create } from 'zustand'
import type { AppendMessage, ThreadMessageLike } from '@assistant-ui/react'
import type {
  BackendMessage,
  BackendThread,
  HitlInterrupt,
  ResumeInterruptRequest
} from '@renderer/lib/types/chat'

// ── Converters ──────────────────────────────────────────────────────────────────

function toThreadMessage(msg: BackendMessage): ThreadMessageLike {
  return {
    id: msg.id,
    role: msg.role as ThreadMessageLike['role'],
    content: [{ type: 'text' as const, text: msg.content }],
    createdAt: new Date(msg.createdAt)
  }
}

function toBackendMessage(msg: ThreadMessageLike): BackendMessage {
  const text = (msg.content as Array<{ type: string; text?: string }>)
    .filter((c) => c.type === 'text')
    .map((c) => c.text ?? '')
    .join('')
  return {
    id: msg.id ?? crypto.randomUUID(),
    role: msg.role as string,
    content: text,
    createdAt: msg.createdAt?.toISOString() ?? new Date().toISOString()
  }
}

// ── Helpers ─────────────────────────────────────────────────────────────────────

/** Update a single assistant message's content part by type */
function updateAssistantPart(
  state: ChatState,
  threadId: string,
  assistantId: string,
  partType: 'text' | 'reasoning',
  value: string
): Partial<ChatState> {
  const msgs = state.messagesByThread[threadId]
  if (!msgs) return {}

  return {
    messagesByThread: {
      ...state.messagesByThread,
      [threadId]: msgs.map((m) => {
        if (m.id !== assistantId) return m
        const parts = [...(m.content as Array<{ type: string; text?: string }>)]
        const idx = parts.findIndex((p) => p.type === partType)
        if (idx >= 0) {
          parts[idx] = { ...parts[idx], text: value }
        } else if (partType === 'reasoning') {
          parts.unshift({ type: 'reasoning', text: value })
        } else {
          parts.push({ type: 'text', text: value })
        }
        return { ...m, content: parts as ThreadMessageLike['content'] }
      })
    }
  }
}

// ── State & Actions ─────────────────────────────────────────────────────────────

interface ChatState {
  threads: BackendThread[]
  currentThreadId: string
  isLoadingThreads: boolean
  messagesByThread: Record<string, ThreadMessageLike[]>
  isRunning: boolean
  pendingInterruptByThread: Record<string, HitlInterrupt>
}

interface ChatActions {
  loadThreads: () => Promise<void>
  createThread: () => Promise<void>
  switchThread: (threadId: string) => Promise<void>
  deleteThread: (threadId: string) => Promise<void>
  renameThread: (threadId: string, title: string) => Promise<void>
  setMessagesForThread: (threadId: string, messages: ThreadMessageLike[]) => void
  sendMessage: (message: AppendMessage) => Promise<void>
  editMessage: (message: AppendMessage) => Promise<void>
  reloadMessage: (parentId: string | null) => Promise<void>
  cancelMessage: () => void
  resolveInterrupt: (threadId: string, decision: 'accept' | 'reject') => Promise<void>
  dismissInterrupt: (threadId: string) => void
}

export type ChatStore = ChatState & ChatActions

// ── Store ───────────────────────────────────────────────────────────────────────

export const useChatStore = create<ChatStore>()((set, get) => {
  // ── Core stream runner ────────────────────────────────────────────────────
  // start() kicks off the IPC call; returns the result envelope.
  const runStream = async (
    threadId: string,
    snapshotMsgs: ThreadMessageLike[], // used to revert on error
    assistantId: string,
    start: () => Promise<{ success: boolean; error?: string }>
  ): Promise<void> => {
    // Register ALL listeners before start() so no events are missed
    window.api.chat.onStreamChunk((chunk) => {
      if (chunk.type === 'text') {
        set((s) => updateAssistantPart(s, threadId, assistantId, 'text', chunk.data))
      } else if (chunk.type === 'reasoning') {
        set((s) => updateAssistantPart(s, threadId, assistantId, 'reasoning', chunk.data))
      }
    })

    window.api.chat.onInterrupt((interrupt) => {
      set((s) => ({
        pendingInterruptByThread: { ...s.pendingInterruptByThread, [threadId]: interrupt },
        // Wipe any placeholder text — AI hasn't responded yet
        messagesByThread: {
          ...s.messagesByThread,
          [threadId]: (s.messagesByThread[threadId] ?? []).map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: (
                    (m.content as unknown as Array<{ type: string }>).filter(
                      (p) => p.type !== 'text'
                    ) as unknown
                  ) as ThreadMessageLike['content']
                }
              : m
          )
        }
      }))
    })

    window.api.chat.onStatus((label) => {
      set((s) => updateAssistantPart(s, threadId, assistantId, 'text', `_${label}…_`))
    })

    try {
      const result = await start()
      if (!result.success && result.error === 'cancelled') return
      if (!result.success) throw new Error(result.error ?? 'stream failed')
    } catch (err: unknown) {
      set({
        messagesByThread: {
          ...get().messagesByThread,
          [threadId]: snapshotMsgs
        }
      })
      throw err
    } finally {
      window.api.chat.removeAllStreamListeners()
      set({ isRunning: false })
    }
  }

  const streamResponse = async (
    threadId: string,
    conversationMsgs: ThreadMessageLike[]
  ): Promise<void> => {
    const assistantId = `asst-${Date.now()}`
    const placeholder: ThreadMessageLike = {
      id: assistantId,
      role: 'assistant',
      content: [{ type: 'text' as const, text: '' }],
      createdAt: new Date()
    }

    set({
      isRunning: true,
      messagesByThread: {
        ...get().messagesByThread,
        [threadId]: [...conversationMsgs, placeholder]
      }
    })

    const backendMsgs = conversationMsgs.map(toBackendMessage)
    await runStream(threadId, conversationMsgs, assistantId, () =>
      window.api.chat.sendMessage(threadId, backendMsgs)
    )
  }

  // ── Animated title reveal ─────────────────────────────────────────────────
  const streamTitle = async (threadId: string, title: string): Promise<void> => {
    window.api.chat.updateThread(threadId, { title }).catch((err) => {
      console.error('[ChatStore] streamTitle API:', err)
    })

    for (let i = 1; i <= title.length; i++) {
      set((s) => ({
        threads: s.threads.map((t) => (t.id === threadId ? { ...t, title: title.slice(0, i) } : t))
      }))
      if (i < title.length) await new Promise<void>((r) => setTimeout(r, 25))
    }
  }

  return {
    // ── Initial state ───────────────────────────────────────────────────────
    threads: [],
    currentThreadId: '',
    isLoadingThreads: false,
    messagesByThread: {},
    isRunning: false,
    pendingInterruptByThread: {},

    // ── Thread actions ──────────────────────────────────────────────────────

    loadThreads: async () => {
      set({ isLoadingThreads: true })
      try {
        const result = await window.api.chat.getThreads()
        if (!result.success) throw new Error(result.error)
        const all = result.data ?? []
        set({ threads: all, isLoadingThreads: false })

        if (all.length > 0 && !get().currentThreadId) {
          await get().switchThread(all[0].id)
        } else if (all.length === 0) {
          await get().createThread()
        }
      } catch (err) {
        console.error('[ChatStore] loadThreads:', err)
        set({ isLoadingThreads: false })
        const fallbackId = `local-${Date.now()}`
        const fallback: BackendThread = {
          id: fallbackId,
          title: 'New Chat',
          status: 'regular',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }
        set({
          threads: [fallback],
          currentThreadId: fallbackId,
          messagesByThread: { ...get().messagesByThread, [fallbackId]: [] }
        })
      }
    },

    createThread: async () => {
      try {
        const result = await window.api.chat.createThread()
        if (!result.success) throw new Error(result.error)
        const thread = result.data!
        set((s) => ({
          threads: [thread, ...s.threads],
          currentThreadId: thread.id,
          messagesByThread: { ...s.messagesByThread, [thread.id]: [] }
        }))
      } catch (err) {
        console.error('[ChatStore] createThread:', err)
        const id = `local-${Date.now()}`
        const local: BackendThread = {
          id,
          title: 'New Chat',
          status: 'regular',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }
        set((s) => ({
          threads: [local, ...s.threads],
          currentThreadId: id,
          messagesByThread: { ...s.messagesByThread, [id]: [] }
        }))
      }
    },

    switchThread: async (threadId) => {
      set({ currentThreadId: threadId })
      if (get().messagesByThread[threadId] === undefined) {
        try {
          const result = await window.api.chat.getMessages(threadId)
          if (!result.success) throw new Error(result.error)
          const msgs = result.data ?? []
          set((s) => ({
            messagesByThread: { ...s.messagesByThread, [threadId]: msgs.map(toThreadMessage) }
          }))
        } catch (err) {
          console.error('[ChatStore] switchThread – load messages:', err)
          set((s) => ({ messagesByThread: { ...s.messagesByThread, [threadId]: [] } }))
        }
      }
    },

    deleteThread: async (threadId) => {
      try {
        await window.api.chat.deleteThread(threadId)
      } catch (err) {
        console.error('[ChatStore] deleteThread:', err)
      }
      const { threads, currentThreadId, messagesByThread } = get()
      const remaining = threads.filter((t) => t.id !== threadId)
      const newMsgs = { ...messagesByThread }
      delete newMsgs[threadId]
      set({
        threads: remaining,
        currentThreadId: currentThreadId === threadId ? (remaining[0]?.id ?? '') : currentThreadId,
        messagesByThread: newMsgs
      })
      if (!get().currentThreadId) await get().createThread()
    },

    renameThread: async (threadId, title) => {
      try {
        await window.api.chat.updateThread(threadId, { title })
      } catch (err) {
        console.error('[ChatStore] renameThread:', err)
      }
      set((s) => ({
        threads: s.threads.map((t) => (t.id === threadId ? { ...t, title } : t))
      }))
    },

    setMessagesForThread: (threadId, messages) => {
      set((s) => ({ messagesByThread: { ...s.messagesByThread, [threadId]: messages } }))
    },

    // ── Message actions ─────────────────────────────────────────────────────

    sendMessage: async (message) => {
      const { currentThreadId } = get()
      if (!currentThreadId) return

      const textPart = message.content.find((c) => c.type === 'text')
      if (!textPart || textPart.type !== 'text') return

      const userMsg: ThreadMessageLike = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: message.content,
        createdAt: new Date()
      }

      const current = get().messagesByThread[currentThreadId] ?? []
      const conversation = [...current, userMsg]

      if (current.length === 0) {
        const tid = currentThreadId
        window.api.chat
          .generateTitle(textPart.text)
          .then((result) => {
            const title = result.success ? (result.data ?? 'New Chat') : 'New Chat'
            return streamTitle(tid, title)
          })
          .catch(() => streamTitle(tid, textPart.text.slice(0, 60)).catch(() => {}))
      }

      await streamResponse(currentThreadId, conversation)
    },

    editMessage: async (message) => {
      const { currentThreadId } = get()
      if (!currentThreadId) return

      const current = get().messagesByThread[currentThreadId] ?? []
      const parentIdx = message.parentId ? current.findIndex((m) => m.id === message.parentId) : -1
      const trimmed = parentIdx >= 0 ? current.slice(0, parentIdx + 1) : []

      const editedMsg: ThreadMessageLike = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: message.content,
        createdAt: new Date()
      }

      await streamResponse(currentThreadId, [...trimmed, editedMsg])
    },

    reloadMessage: async (parentId) => {
      const { currentThreadId } = get()
      if (!currentThreadId) return

      const current = get().messagesByThread[currentThreadId] ?? []
      let conversation: ThreadMessageLike[]

      if (parentId) {
        const idx = current.findIndex((m) => m.id === parentId)
        conversation = idx >= 0 ? current.slice(0, idx + 1) : current
      } else {
        const lastAsst = [...current].reverse().findIndex((m) => m.role === 'assistant')
        conversation = lastAsst >= 0 ? current.slice(0, current.length - 1 - lastAsst) : current
      }

      await streamResponse(currentThreadId, conversation)
    },

    cancelMessage: () => {
      void window.api.chat.cancelStream()
      set({ isRunning: false })
    },

    // ── HITL actions ────────────────────────────────────────────────────────

    resolveInterrupt: async (threadId, decision) => {
      const interrupt = get().pendingInterruptByThread[threadId]
      if (!interrupt) return

      set((s) => {
        const { [threadId]: _, ...rest } = s.pendingInterruptByThread
        return { pendingInterruptByThread: rest }
      })

      const req: ResumeInterruptRequest = {
        threadId,
        interruptId: interrupt.interruptId,
        conversationId: interrupt.conversationId,
        decisions: interrupt.actionRequests.map((r) => ({
          type: decision === 'accept' ? 'approve' : 'reject',
          task_id: r.taskId,
          action: r.action,
          args: r.args
        }))
      }

      const currentMsgs = get().messagesByThread[threadId] ?? []
      const assistantId = `asst-${Date.now()}`
      const placeholder: ThreadMessageLike = {
        id: assistantId,
        role: 'assistant',
        content: [{ type: 'text' as const, text: '' }],
        createdAt: new Date()
      }

      set({
        isRunning: true,
        messagesByThread: {
          ...get().messagesByThread,
          [threadId]: [...currentMsgs, placeholder]
        }
      })

      await runStream(threadId, currentMsgs, assistantId, () =>
        window.api.chat.resumeInterrupt(req)
      )
    },

    dismissInterrupt: (threadId) => {
      set((s) => {
        const { [threadId]: _, ...rest } = s.pendingInterruptByThread
        return { pendingInterruptByThread: rest }
      })
    }
  }
})
