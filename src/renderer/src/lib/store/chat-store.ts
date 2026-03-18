/**
 * chat-store.ts
 *
 * Zustand v5 store that owns all thread + message state.
 * The ChatRuntimeProvider (app/provider.tsx) wires this into
 * assistant-ui's ExternalStoreRuntime.
 */

import { create } from 'zustand'
import type { StoreApi, UseBoundStore } from 'zustand'
import { castDraft } from 'immer'
import { immer } from 'zustand/middleware/immer'
import type { AppendMessage, ThreadMessageLike } from '@assistant-ui/react'
import { chatApi } from '@/lib/api/chat-api'
import type {
  BackendMessage,
  BackendThread,
  HitlInterrupt,
  ResumeInterruptRequest
} from '@/lib/types/chat'

// ─── Converters ────────────────────────────────────────────────────────────────

const CANVAS_TOOL_NAMES = new Set([
  'render_html',
  'create_artifact',
  'render_artifact',
  'generate_html',
  'write_code'
])

export function toThreadMessage(msg: BackendMessage): ThreadMessageLike {
  // Check both camelCase (from JS mapping) and snake_case (raw Python API)
  const meta = (msg.message_metadata ?? msg.messageMetadata ?? msg.metadata) as
    | Record<string, unknown>
    | undefined
  const artifact = meta?.canvas_artifact as
    | { title?: string; content?: string; language?: string }
    | undefined

  const contentParts: Array<Record<string, unknown>> = [
    { type: 'text' as const, text: msg.content }
  ]

  if (artifact?.content) {
    contentParts.push({
      type: 'tool-call' as const,
      toolCallId: `restored-${msg.id}`,
      toolName: 'render_html',
      args: {
        code: artifact.content,
        title: artifact.title ?? 'Artifact',
        language: artifact.language ?? 'html'
      },
      result: { success: true },
      status: { type: 'complete' as const }
    })
  }

  return {
    id: msg.id,
    role: msg.role as ThreadMessageLike['role'],
    content: contentParts as unknown as ThreadMessageLike['content'],
    createdAt: new Date(msg.createdAt)
  }
}

export function toBackendMessage(msg: ThreadMessageLike): BackendMessage {
  const text = (msg.content as Array<{ type: string; text?: string }>)
    .filter((c) => c.type === 'text')
    .map((c) => c.text ?? '')
    .join('')
  return {
    id: msg.id ?? crypto.randomUUID(),
    role: msg.role as BackendMessage['role'],
    content: text,
    createdAt: msg.createdAt?.toISOString() ?? new Date().toISOString()
  }
}

// ─── State & Actions types ─────────────────────────────────────────────────────

interface ChatState {
  threads: BackendThread[]
  currentThreadId: string
  isLoadingThreads: boolean
  /** Messages keyed by threadId. Lazily loaded on first switch. */
  messagesByThread: Record<string, ThreadMessageLike[]>
  isRunning: boolean
  abortController: AbortController | null
  /** Pending HITL interrupt keyed by threadId. */
  pendingInterruptByThread: Record<string, HitlInterrupt>
  /** Whether the canvas panel is open, keyed by threadId. */
  canvasOpenByThread: Record<string, boolean>
  /** The toolCallId of the currently displayed artifact, keyed by threadId. */
  selectedArtifactByThread: Record<string, string>
}

interface ChatActions {
  // ── Thread actions ─────────────────────────────────────────────────────────
  loadThreads: () => Promise<void>
  createThread: () => Promise<void>
  switchThread: (threadId: string) => Promise<void>
  deleteThread: (threadId: string) => Promise<void>
  renameThread: (threadId: string, title: string) => Promise<void>
  archiveThread: (threadId: string) => Promise<void>
  unarchiveThread: (threadId: string) => Promise<void>

  // ── Message actions ────────────────────────────────────────────────────────
  setMessagesForThread: (threadId: string, messages: ThreadMessageLike[]) => void
  sendMessage: (message: AppendMessage) => Promise<void>
  editMessage: (message: AppendMessage) => Promise<void>
  reloadMessage: (parentId: string | null) => Promise<void>
  cancelMessage: () => void

  // ── HITL actions ──────────────────────────────────────────────────────────
  resolveInterrupt: (threadId: string, decisionType: 'accept' | 'reject') => Promise<void>
  dismissInterrupt: (threadId: string) => void
  /** DEV ONLY — inject a fake interrupt into the current thread for testing. */
  __dev_triggerFakeInterrupt: (threadId: string) => void
  /** DEV ONLY — inject a fake render_html artifact tool-call for testing the canvas panel. */
  __dev_triggerFakeArtifact: (threadId: string) => void
  // ── Canvas actions ────────────────────────────────────────────────────────
  openCanvas: (threadId: string, toolCallId: string) => void
  closeCanvas: (threadId: string) => void
}

export type ChatStore = ChatState & ChatActions

// ─── Helpers ───────────────────────────────────────────────────────────────────

const INITIAL_STATE: ChatState = {
  threads: [],
  currentThreadId: '',
  isLoadingThreads: false,
  messagesByThread: {},
  isRunning: false,
  abortController: null,
  pendingInterruptByThread: {},
  canvasOpenByThread: {},
  selectedArtifactByThread: {}
}

// ─── Store ─────────────────────────────────────────────────────────────────────

export const useChatStore = create<ChatStore>()(
  immer((set, get) => {
    // ── Core streaming helper ────────────────────────────────────────────────
    /**
     * Replaces the messages for `threadId` with `conversationMsgs`,
     * appends an empty assistant placeholder, then streams the response.
     *
     * `apiFn` overrides the default `chatApi.sendMessage` call — used by
     * `resolveInterrupt` to route through `/ai/resume-interrupt` instead.
     */
    type StreamApiFn = (
      onChunk: (accumulatedText: string) => void,
      onStatus: ((label: string) => void) | undefined,
      onReasoning: ((accumulatedReasoning: string) => void) | undefined,
      onInterrupt: ((interrupt: HitlInterrupt) => void) | undefined,
      onToolCall:
        | ((toolCallId: string, toolName: string, args: Record<string, unknown>) => void)
        | undefined,
      onToolResult: ((toolCallId: string, result: unknown) => void) | undefined,
      signal: AbortSignal
    ) => Promise<BackendMessage>

    const streamResponse = async (
      threadId: string,
      conversationMsgs: ThreadMessageLike[],
      apiFn?: StreamApiFn
    ): Promise<void> => {
      const assistantId = `asst-${Date.now()}`
      const placeholder: ThreadMessageLike = {
        id: assistantId,
        role: 'assistant',
        // Start with a reasoning part; text part will be ADDED alongside it (not replace)
        content: [{ type: 'reasoning' as const, text: '' }],
        createdAt: new Date()
      }
      const ac = new AbortController()
      // Each thinking step: { stepLabel: "Bước N", agentLabel, startOffset }
      const steps: Array<{
        stepLabel: string
        agentLabel: string
        startOffset: number
      }> = []
      let accThinkingText = ''

      /**
       * Build reasoning markdown — just the raw accumulated thinking text,
       * no step headings injected.
       */
      const buildReasoningText = () => accThinkingText

      /** Ensure a default step exists when reasoning starts without any onStatus */
      const ensureFirstStep = () => {
        if (steps.length === 0) {
          steps.push({ stepLabel: 'Bước 1', agentLabel: '', startOffset: 0 })
        }
      }

      /** Helper to patch only the reasoning content part (preserves tool-call parts) */
      const updateReasoning = (reasoningText: string) => {
        set((draft) => {
          const msgs = draft.messagesByThread[threadId]
          if (!msgs) return
          const msg = msgs.find((m) => m.id === assistantId)
          if (!msg) return
          const parts = msg.content as Array<{ type: string; text?: string }>
          const idx = parts.findIndex((p) => p.type === 'reasoning')
          if (idx >= 0) {
            parts[idx].text = reasoningText
          } else {
            // Prepend reasoning before everything else
            ;(msg.content as Array<unknown>).unshift(
              castDraft({ type: 'reasoning' as const, text: reasoningText })
            )
          }
        })
      }

      set((draft) => {
        draft.isRunning = true
        draft.abortController = ac
        draft.messagesByThread[threadId] = castDraft([...conversationMsgs, placeholder])
      })

      try {
        const backendMsgs = conversationMsgs.map(toBackendMessage)

        // Track which tool-call IDs have been added to the message
        const activeToolCallIds = new Set<string>()

        /** Add or update a tool-call content part in the assistant message */
        const handleToolCall = (
          toolCallId: string,
          toolName: string,
          args: Record<string, unknown>
        ) => {
          const CANVAS_TOOLS = new Set([
            'render_html',
            'create_artifact',
            'render_artifact',
            'generate_html',
            'write_code'
          ])
          if (!activeToolCallIds.has(toolCallId)) {
            activeToolCallIds.add(toolCallId)
            set((draft) => {
              const msgs = draft.messagesByThread[threadId]
              if (!msgs) return
              const msg = msgs.find((m) => m.id === assistantId)
              if (!msg) return
              ;(msg.content as Array<unknown>).push(
                castDraft({
                  type: 'tool-call' as const,
                  toolCallId,
                  toolName,
                  args,
                  status: { type: 'running' as const }
                })
              )
              // Auto-open canvas only when code is already present in the first call
              // (e.g. from data-assistant-message). If args.code is empty, wait for
              // the streaming update branch below to open it.
              if (CANVAS_TOOLS.has(toolName) && (args.code as string | undefined)) {
                draft.canvasOpenByThread[threadId] = true
                draft.selectedArtifactByThread[threadId] = toolCallId
              }
            })
          } else {
            // Streaming args update — only update args of existing part
            set((draft) => {
              const msgs = draft.messagesByThread[threadId]
              if (!msgs) return
              const msg = msgs.find((m) => m.id === assistantId)
              if (!msg) return
              const parts = msg.content as Array<{
                type: string
                toolCallId?: string
                toolName?: string
                args?: unknown
              }>
              const part = parts.find((p) => p.type === 'tool-call' && p.toolCallId === toolCallId)
              if (part) {
                const prevCode =
                  ((part.args as Record<string, unknown> | undefined)?.code as
                    | string
                    | undefined) ?? ''
                part.args = castDraft(args)
                // Auto-open canvas the first time code starts streaming
                const newCode = (args.code as string | undefined) ?? ''
                if (
                  !prevCode &&
                  newCode &&
                  CANVAS_TOOLS.has((part.toolName as string | undefined) ?? '')
                ) {
                  draft.canvasOpenByThread[threadId] = true
                  draft.selectedArtifactByThread[threadId] = toolCallId
                }
              }
            })
          }
        }

        /** Mark a tool-call part as complete with its result */
        const handleToolResult = (toolCallId: string, result: unknown) => {
          const CANVAS_TOOLS = new Set([
            'render_html',
            'create_artifact',
            'render_artifact',
            'generate_html',
            'write_code'
          ])
          set((draft) => {
            const msgs = draft.messagesByThread[threadId]
            if (!msgs) return
            const msg = msgs.find((m) => m.id === assistantId)
            if (!msg) return
            const parts = msg.content as Array<{
              type: string
              toolCallId?: string
              toolName?: string
              result?: unknown
              status?: unknown
            }>
            const part = parts.find((p) => p.type === 'tool-call' && p.toolCallId === toolCallId)
            if (part) {
              part.result = castDraft(result)
              part.status = castDraft({ type: 'complete' as const })
              // Auto-open canvas panel when an artifact tool completes
              if (CANVAS_TOOLS.has((part.toolName as string | undefined) ?? '')) {
                draft.canvasOpenByThread[threadId] = true
                draft.selectedArtifactByThread[threadId] = toolCallId
              }
            }
          })
        }

        const caller: StreamApiFn =
          apiFn ??
          ((onChunk, onStatus, onReasoning, onInterrupt, onToolCall, onToolResult, signal) =>
            chatApi.sendMessage(
              threadId,
              backendMsgs,
              onChunk,
              onStatus,
              onReasoning,
              onInterrupt,
              onToolCall,
              onToolResult,
              signal
            ))

        await caller(
          // onChunk: update text part surgically (preserves reasoning + tool-call parts)
          (accText) => {
            set((draft) => {
              const msgs = draft.messagesByThread[threadId]
              if (!msgs) return
              const msg = msgs.find((m) => m.id === assistantId)
              if (!msg) return
              const parts = msg.content as Array<{
                type: string
                text?: string
              }>
              const idx = parts.findIndex((p) => p.type === 'text')
              if (idx >= 0) {
                parts[idx].text = accText
              } else {
                // Insert text after reasoning, before any tool-call parts
                const firstToolCallIdx = parts.findIndex((p) => p.type === 'tool-call')
                const insertAt = firstToolCallIdx >= 0 ? firstToolCallIdx : parts.length
                ;(msg.content as Array<unknown>).splice(
                  insertAt,
                  0,
                  castDraft({ type: 'text' as const, text: accText })
                )
              }
            })
          },
          // onStatus: start a new numbered step, store agent label separately
          (agentLabel) => {
            const n = steps.length + 1
            steps.push({
              stepLabel: `Bước ${n}`,
              agentLabel,
              startOffset: accThinkingText.length
            })
            updateReasoning(buildReasoningText())
          },
          // onReasoning: accumulate thinking text
          (accThinking) => {
            ensureFirstStep()
            accThinkingText = accThinking
            updateReasoning(buildReasoningText())
          },
          // onInterrupt: store the pending interrupt; also wipe any backend
          // notification text (e.g. "Tool execution requires approval.") that
          // arrived as text-delta before the interrupt event.
          (interrupt) => {
            set((draft) => {
              draft.pendingInterruptByThread[threadId] = interrupt
              const msgs = draft.messagesByThread[threadId]
              if (!msgs) return
              const msg = msgs.find((m) => m.id === assistantId)
              if (!msg) return
              // Remove text parts — they are backend UI hints, not real content
              const parts = msg.content as Array<{ type: string }>
              ;(msg as { content: unknown }).content = castDraft(
                parts.filter((p) => p.type !== 'text')
              )
            })
          },
          handleToolCall,
          handleToolResult,
          ac.signal
        )
      } catch (err: unknown) {
        if ((err as Error)?.name === 'AbortError') {
          // Cancelled by user — keep whatever text was streamed
          return
        }
        // On real error, remove the broken placeholder
        set((draft) => {
          draft.messagesByThread[threadId] = castDraft(conversationMsgs)
        })
        throw err
      } finally {
        set((draft) => {
          draft.isRunning = false
          draft.abortController = null
        })
      }
    }

    /**
     * Fake-streams a title onto a thread: persists to the backend immediately,
     * then reveals the title one character at a time on the UI.
     */
    const streamTitle = async (threadId: string, title: string): Promise<void> => {
      // Persist in the background — don't block the animation
      chatApi.updateThread(threadId, { title }).catch((err) => {
        console.error('[ChatStore] streamTitle API:', err)
      })

      for (let i = 1; i <= title.length; i++) {
        set((draft) => {
          const thread = draft.threads.find((t) => t.id === threadId)
          if (thread) thread.title = title.slice(0, i)
        })
        if (i < title.length) {
          await new Promise<void>((r) => setTimeout(r, 25))
        }
      }
    }

    return {
      ...INITIAL_STATE,

      // ── Thread actions ─────────────────────────────────────────────────────

      loadThreads: async () => {
        set((draft) => {
          draft.isLoadingThreads = true
        })
        try {
          const all = await chatApi.getThreads()
          set((draft) => {
            draft.threads = all
            draft.isLoadingThreads = false
          })

          const active = all.filter((t) => t.status !== 'archived')
          if (active.length > 0 && !get().currentThreadId) {
            await get().switchThread(active[0].id)
          } else if (all.length === 0) {
            await get().createThread()
          }
        } catch (err) {
          console.error('[ChatStore] loadThreads:', err)
          set((draft) => {
            draft.isLoadingThreads = false
          })
          // Fallback: start with a local thread so the UI is usable
          const fallbackId = `local-${Date.now()}`
          const fallback: BackendThread = {
            id: fallbackId,
            title: 'New Chat',
            status: 'regular',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          }
          set((draft) => {
            draft.threads = [fallback]
            draft.currentThreadId = fallbackId
            draft.messagesByThread[fallbackId] = []
          })
        }
      },

      createThread: async () => {
        try {
          const thread = await chatApi.createThread()
          set((draft) => {
            draft.threads.unshift(thread)
            draft.currentThreadId = thread.id
            draft.messagesByThread[thread.id] = []
          })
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
          set((draft) => {
            draft.threads.unshift(local)
            draft.currentThreadId = id
            draft.messagesByThread[id] = []
          })
        }
      },

      switchThread: async (threadId) => {
        set((draft) => {
          draft.currentThreadId = threadId
        })
        // Lazy-load messages if not yet cached
        if (get().messagesByThread[threadId] === undefined) {
          try {
            const msgs = await chatApi.getMessages(threadId)
            const converted = msgs.map(toThreadMessage)
            set((draft) => {
              draft.messagesByThread[threadId] = castDraft(converted)
              // Restore canvas panel if any message has a completed canvas artifact
              let lastArtifactId: string | undefined
              outer: for (let i = converted.length - 1; i >= 0; i--) {
                const parts = converted[i].content as unknown as Array<Record<string, unknown>>
                for (let j = parts.length - 1; j >= 0; j--) {
                  const p = parts[j]
                  if (
                    p.type === 'tool-call' &&
                    CANVAS_TOOL_NAMES.has((p.toolName as string | undefined) ?? '') &&
                    p.result !== undefined
                  ) {
                    lastArtifactId = p.toolCallId as string
                    break outer
                  }
                }
              }
              if (lastArtifactId) {
                draft.canvasOpenByThread[threadId] = true
                draft.selectedArtifactByThread[threadId] = lastArtifactId
              }
            })
          } catch (err) {
            console.error('[ChatStore] switchThread – load messages:', err)
            set((draft) => {
              draft.messagesByThread[threadId] = []
            })
          }
        }
      },

      deleteThread: async (threadId) => {
        try {
          await chatApi.deleteThread(threadId)
        } catch (err) {
          console.error('[ChatStore] deleteThread:', err)
        }
        set((draft) => {
          draft.threads = draft.threads.filter((t) => t.id !== threadId)
          delete draft.messagesByThread[threadId]
          if (draft.currentThreadId === threadId) {
            draft.currentThreadId = draft.threads.find((t) => t.status !== 'archived')?.id ?? ''
          }
        })
        if (!get().currentThreadId) await get().createThread()
      },

      renameThread: async (threadId, title) => {
        try {
          await chatApi.updateThread(threadId, { title })
        } catch (err) {
          console.error('[ChatStore] renameThread:', err)
        }
        set((draft) => {
          const thread = draft.threads.find((t) => t.id === threadId)
          if (thread) thread.title = title
        })
      },

      archiveThread: async (threadId) => {
        // Archive is a local-UI concept — backend does not store status
        set((draft) => {
          const thread = draft.threads.find((t) => t.id === threadId)
          if (thread) thread.status = 'archived'
        })
        if (get().currentThreadId === threadId) {
          const next = get().threads.find((t) => t.status !== 'archived' && t.id !== threadId)
          next ? await get().switchThread(next.id) : await get().createThread()
        }
      },

      unarchiveThread: async (threadId) => {
        // Archive is a local-UI concept — backend does not store status
        set((draft) => {
          const thread = draft.threads.find((t) => t.id === threadId)
          if (thread) thread.status = 'regular'
        })
      },

      // ── Message actions ────────────────────────────────────────────────────

      setMessagesForThread: (threadId, messages) => {
        set((draft) => {
          draft.messagesByThread[threadId] = castDraft(messages)
        })
      },

      sendMessage: async (message) => {
        const { currentThreadId } = get()
        if (!currentThreadId) return

        const textPart = message.content.find((c) => c.type === 'text')
        if (!textPart || textPart.type !== 'text') {
          throw new Error('Only text messages are supported')
        }

        const userMsg: ThreadMessageLike = {
          id: `user-${Date.now()}`,
          role: 'user',
          content: message.content,
          createdAt: new Date()
        }

        const current = get().messagesByThread[currentThreadId] ?? []
        const conversation = [...current, userMsg]

        // Fire generate-title in background on first message (parallel with stream)
        const isFirstMessage = current.length === 0
        if (isFirstMessage) {
          const threadIdSnapshot = currentThreadId
          chatApi
            .generateTitle(textPart.text)
            .then((title) => streamTitle(threadIdSnapshot, title))
            .catch(() => {
              streamTitle(threadIdSnapshot, textPart.text.slice(0, 60)).catch(() => {})
            })
        }

        await streamResponse(currentThreadId, conversation)
      },

      editMessage: async (message) => {
        const { currentThreadId } = get()
        if (!currentThreadId) return

        const current = get().messagesByThread[currentThreadId] ?? []
        // Truncate history to just before the edited message's parent
        const parentIdx = message.parentId
          ? current.findIndex((m) => m.id === message.parentId)
          : -1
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
          // Drop the last assistant message
          const lastAsst = [...current].reverse().findIndex((m) => m.role === 'assistant')
          conversation = lastAsst >= 0 ? current.slice(0, current.length - 1 - lastAsst) : current
        }

        await streamResponse(currentThreadId, conversation)
      },

      cancelMessage: () => {
        get().abortController?.abort()
        set((draft) => {
          draft.isRunning = false
          draft.abortController = null
        })
      },

      // ── HITL actions ───────────────────────────────────────────────────────

      resolveInterrupt: async (threadId, decisionType) => {
        const interrupt = get().pendingInterruptByThread[threadId]
        if (!interrupt) return

        // Clear the card immediately so UI feels responsive
        set((draft) => {
          delete draft.pendingInterruptByThread[threadId]
        })

        // Map UI decision to backend contract: "accept" → "approve"
        const apiDecisionType = decisionType === 'accept' ? 'approve' : 'reject'

        const resumeReq: ResumeInterruptRequest = {
          threadId,
          interruptId: interrupt.interruptId,
          conversationId: interrupt.conversationId,
          decisions: interrupt.actionRequests.map((req) => ({
            type: apiDecisionType,
            task_id: req.taskId,
            action: req.action,
            args: req.args
          }))
        }

        // /ai/resume-interrupt streams back SSE for both approval and rejection.
        // Route it through streamResponse so placeholder/tool-call/reasoning
        // logic is fully reused — no extra /api/chat call is made.
        const currentMsgs = get().messagesByThread[threadId] ?? []
        try {
          await streamResponse(
            threadId,
            currentMsgs,
            (onChunk, onStatus, onReasoning, onInterrupt, onToolCall, onToolResult, signal) =>
              chatApi.resumeInterruptStream(
                resumeReq,
                onChunk,
                onStatus,
                onReasoning,
                onInterrupt,
                onToolCall,
                onToolResult,
                signal
              )
          )
        } catch (err) {
          console.error('[ChatStore] resolveInterrupt:', err)
          set((draft) => {
            draft.pendingInterruptByThread[threadId] = interrupt
          })
        }
      },

      dismissInterrupt: (threadId) => {
        set((draft) => {
          delete draft.pendingInterruptByThread[threadId]
        })
      },

      __dev_triggerFakeInterrupt: (threadId: string) => {
        set((draft) => {
          draft.pendingInterruptByThread[threadId] = {
            interruptId: `fake-${Date.now()}`,
            conversationId: threadId,
            actionRequests: [
              {
                action: 'send_email',
                args: {
                  to: 'nguyen.van.a@example.com',
                  subject: 'Báo cáo tháng 3',
                  body: 'Kính gửi...'
                },
                description:
                  'Agent chuẩn bị gửi email với tiêu đề: "Báo cáo tháng 3". Hãy xác nhận để tiếp tục.',
                taskId: 'task-001',
                toolCallId: 'tool-call-001',
                allowedDecisions: null
              }
            ]
          }
        })
      },

      __dev_triggerFakeArtifact: (threadId: string) => {
        const toolCallId = `fake-tool-${Date.now()}`
        const fakeHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Trang Demo</title>
  <style>
    body { font-family: sans-serif; display: flex; justify-content: center;
           align-items: center; min-height: 100vh; margin: 0;
           background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); }
    .card { background: white; border-radius: 16px; padding: 2rem 3rem;
            box-shadow: 0 20px 60px rgba(0,0,0,.3); text-align: center; }
    h1 { color: #4f46e5; margin-bottom: .5rem; }
    p  { color: #6b7280; }
    button { margin-top: 1rem; padding: .5rem 1.5rem;
             background: #4f46e5; color: white; border: none;
             border-radius: 8px; cursor: pointer; font-size: 1rem; }
    button:hover { background: #4338ca; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Hello, Canvas! 🎨</h1>
    <p>Đây là trang HTML được render bởi AI agent.</p>
    <button onclick="this.textContent='✅ Clicked!'">Click me</button>
  </div>
</body>
</html>`

        // Add a fake assistant message containing a completed render_html tool-call
        set((draft) => {
          const msgs = draft.messagesByThread[threadId] ?? []
          const fakeMsg = castDraft({
            id: `fake-asst-${Date.now()}`,
            role: 'assistant' as const,
            content: castDraft([
              {
                type: 'text' as const,
                text: 'Đây là trang demo tôi tạo cho bạn:'
              },
              {
                type: 'tool-call' as const,
                toolCallId,
                toolName: 'render_html',
                args: { code: fakeHtml },
                result: { success: true },
                status: { type: 'complete' as const }
              }
            ]),
            createdAt: new Date()
          })
          draft.messagesByThread[threadId] = castDraft([...msgs, fakeMsg] as ThreadMessageLike[])
          // Also auto-open the canvas panel for dev testing
          draft.canvasOpenByThread[threadId] = true
          draft.selectedArtifactByThread[threadId] = toolCallId
        })
      },

      openCanvas: (threadId: string, toolCallId: string) => {
        set((draft) => {
          draft.canvasOpenByThread[threadId] = true
          draft.selectedArtifactByThread[threadId] = toolCallId
        })
      },

      closeCanvas: (threadId: string) => {
        set((draft) => {
          draft.canvasOpenByThread[threadId] = false
        })
      }
    }
  })
) as unknown as UseBoundStore<StoreApi<ChatStore>>
