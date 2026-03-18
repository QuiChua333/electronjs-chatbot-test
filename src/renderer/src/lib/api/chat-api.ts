/**
 * chat-api.ts  (Electron renderer)
 *
 * Mirrors lib/api/chat-api.ts from the Next.js source, but all HTTP calls go
 * through the IPC bridge instead of using fetch() directly.
 *
 *   apiFetch()   → window.electronAPI.apiFetch()  (main proxies to Python backend)
 *   streaming    → window.electronAPI.apiStream() + onStreamChunk / onStreamEnd / onStreamError
 *
 * No base URL or access-token is needed in the renderer; the main process
 * reads BACKEND_URL and ACCESS_TOKEN from .env and injects them automatically.
 */

import type {
  BackendMessage,
  BackendThread,
  CreateThreadRequest,
  UpdateThreadRequest,
  ResumeInterruptRequest,
  GetConversationsResponse,
  ConversationResponse,
  GetMessagesResponse,
  GenerateTitleResponse,
  HitlInterrupt,
  HitlActionRequest
} from '@/lib/types/chat'

const SHOULD_LOG_API = import.meta.env.DEV

function logApi(level: 'info' | 'error', message: string, data?: Record<string, unknown>): void {
  if (!SHOULD_LOG_API) return
  const logger = level === 'error' ? console.error : console.info
  if (data) {
    logger(`[chatApi] ${message}`, data)
    return
  }
  logger(`[chatApi] ${message}`)
}

// ─── IPC helper ────────────────────────────────────────────────────────────────

async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  const method = init?.method ?? 'GET'
  const body =
    init?.body instanceof FormData
      ? undefined // multipart handled separately via apiUpload
      : (init?.body as string | undefined)
  const startedAt = performance.now()

  logApi('info', 'request', {
    method,
    path,
    hasBody: Boolean(body)
  })

  const result = await window.api.apiFetch({ path, method, body })
  const elapsedMs = Math.round(performance.now() - startedAt)

  logApi(result.ok ? 'info' : 'error', 'response', {
    method,
    path,
    status: result.status,
    ok: result.ok,
    elapsedMs
  })

  if (!result.ok) {
    throw new Error(`[chatApi] ${result.status} ${path} — ${result.body}`)
  }

  // Wrap the text body back in a minimal Response-like object so callers can
  // call .json() on it.
  return new Response(result.body, { status: result.status })
}

// ─── API surface ───────────────────────────────────────────────────────────────

export const chatApi = {
  // ── Threads ──────────────────────────────────────────────────────────────

  async getThreads(): Promise<BackendThread[]> {
    const res = await apiFetch('/ai/conversations?page=1&limit=100')
    const json: GetConversationsResponse = await res.json()
    return json.data?.items ?? []
  },

  async createThread(data: CreateThreadRequest = {}): Promise<BackendThread> {
    const res = await apiFetch('/ai/conversations', {
      method: 'POST',
      body: JSON.stringify({ title: 'New Chat', ...data })
    })
    const json: ConversationResponse = await res.json()
    return json.data
  },

  async updateThread(threadId: string, data: UpdateThreadRequest): Promise<BackendThread> {
    const res = await apiFetch(`/ai/conversations/${threadId}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    })
    const json: ConversationResponse = await res.json()
    return json.data
  },

  async deleteThread(threadId: string): Promise<void> {
    await apiFetch(`/ai/conversations/${threadId}`, { method: 'DELETE' })
  },

  // ── Messages ─────────────────────────────────────────────────────────────

  async getMessages(threadId: string): Promise<BackendMessage[]> {
    const res = await apiFetch(`/ai/conversations/${threadId}/messages`)
    const json: GetMessagesResponse = await res.json()
    return json.data?.messages ?? []
  },

  // ── Utilities ────────────────────────────────────────────────────────────

  async generateTitle(message: string): Promise<string> {
    const res = await apiFetch('/conversations/generate-title', {
      method: 'POST',
      body: JSON.stringify({ message })
    })
    const json: GenerateTitleResponse = await res.json()
    return json.data?.title ?? 'New Chat'
  },

  async resumeInterruptStream(
    req: ResumeInterruptRequest,
    onChunk: (accumulatedText: string) => void,
    onStatus: ((label: string) => void) | undefined,
    onReasoning: ((accumulatedReasoning: string) => void) | undefined,
    onInterrupt: ((interrupt: HitlInterrupt) => void) | undefined,
    onToolCall:
      | ((toolCallId: string, toolName: string, args: Record<string, unknown>) => void)
      | undefined,
    onToolResult: ((toolCallId: string, result: unknown) => void) | undefined,
    signal?: AbortSignal
  ): Promise<BackendMessage> {
    return chatApi.sendMessage(
      req.threadId,
      [],
      onChunk,
      onStatus,
      onReasoning,
      onInterrupt,
      onToolCall,
      onToolResult,
      signal,
      undefined,
      '/ai/resume-interrupt',
      req
    )
  },

  /**
   * Stream a new assistant response via IPC.
   *
   * @param overridePath   Internal — used by resumeInterruptStream to call a
   *                       different endpoint with the same stream parsing logic.
   * @param overrideBody   Internal — body override for the override path.
   */
  async sendMessage(
    threadId: string,
    messages: BackendMessage[],
    onChunk: (accumulatedText: string) => void,
    onStatus: ((label: string) => void) | undefined,
    onReasoning: ((accumulatedReasoning: string) => void) | undefined,
    onInterrupt: ((interrupt: HitlInterrupt) => void) | undefined,
    onToolCall:
      | ((toolCallId: string, toolName: string, args: Record<string, unknown>) => void)
      | undefined,
    onToolResult: ((toolCallId: string, result: unknown) => void) | undefined,
    signal?: AbortSignal,
    _customRes?: unknown, // unused in Electron — kept for signature compat
    overridePath?: string,
    overrideBody?: unknown
  ): Promise<BackendMessage> {
    const streamId = crypto.randomUUID()
    const path = overridePath ?? `/api/chat/${threadId}`
    const body = JSON.stringify(overrideBody ?? { messages })
    const startedAt = performance.now()

    logApi('info', 'stream:start', {
      path,
      streamId,
      threadId,
      hasOverridePath: Boolean(overridePath)
    })

    let fullText = ''
    let fullReasoning = ''
    let messageId = `asst-${Date.now()}`
    let buffer = ''
    const streamingToolCalls = new Map<string, { toolName: string; argsText: string }>()
    let canvasToolCallId: string | null = null

    return new Promise<BackendMessage>((resolve, reject) => {
      // ── Subscribe to IPC stream events ─────────────────────────────────────

      const unsubChunk = window.api.onStreamChunk(async ({ streamId: id, chunk }) => {
        if (id !== streamId) return
        if (signal?.aborted) return

        buffer += chunk
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''

        for (const line of lines) {
          const trimmed = line.trim()
          if (!trimmed) continue

          try {
            if (trimmed.startsWith('data:')) {
              const jsonStr = trimmed.slice(5).trim()
              if (!jsonStr || jsonStr === '[DONE]') continue

              const event = JSON.parse(jsonStr) as Record<string, unknown>
              const type = event['type'] as string | undefined

              switch (type) {
                case 'text-delta': {
                  const delta = event['delta'] as string | undefined
                  if (delta) {
                    fullText += delta
                    onChunk(fullText)
                    if (canvasToolCallId && onToolCall) {
                      const code = extractCodeBlockFromMarkdown(fullText)
                      if (code !== null) {
                        onToolCall(canvasToolCallId, 'render_html', { code })
                      }
                    }
                    await Promise.resolve()
                  }
                  break
                }
                case 'text':
                case 'message': {
                  const content =
                    (event['content'] as string | undefined) ??
                    (event['text'] as string | undefined)
                  if (content) {
                    fullText = content
                    onChunk(fullText)
                    await Promise.resolve()
                  }
                  break
                }
                case 'start': {
                  const mid = event['messageId'] as string | undefined
                  if (mid) messageId = mid
                  break
                }
                case 'data-agent-selected': {
                  const agentData = event['data'] as { agent?: string } | undefined
                  const agentName = agentData?.agent ?? 'agent'
                  const label = agentName
                    .replace(/_/g, ' ')
                    .replace(/\b\w/g, (c) => c.toUpperCase())
                  onStatus?.(label)
                  if (agentName === 'canvas_agent' && onToolCall) {
                    canvasToolCallId = `canvas-${messageId}`
                    onToolCall(canvasToolCallId, 'render_html', {})
                  }
                  break
                }
                case 'thinking-delta':
                case 'reasoning-delta': {
                  const delta = event['delta'] as string | undefined
                  if (delta) {
                    fullReasoning += delta
                    onReasoning?.(fullReasoning)
                    await Promise.resolve()
                  }
                  break
                }
                case 'thinking':
                case 'reasoning': {
                  const thinkText =
                    (event['text'] as string | undefined) ??
                    (event['content'] as string | undefined)
                  if (thinkText) {
                    fullReasoning += thinkText
                    onReasoning?.(fullReasoning)
                    await Promise.resolve()
                  }
                  break
                }
                case 'data-thinking':
                case 'data-reasoning': {
                  const thinkData = event['data'] as
                    | { text?: string; delta?: string; content?: string }
                    | undefined
                  const thinkContent = thinkData?.delta ?? thinkData?.text ?? thinkData?.content
                  if (thinkContent) {
                    fullReasoning += thinkContent
                    onReasoning?.(fullReasoning)
                    await Promise.resolve()
                  }
                  break
                }
                case 'data-assistant-message': {
                  const msgData = event['data'] as
                    | {
                        message?: {
                          id?: string
                          message_metadata?: {
                            canvas_artifact?: {
                              title?: string
                              content?: string
                              language?: string
                            }
                          }
                          metadata?: {
                            canvas_artifact?: {
                              title?: string
                              content?: string
                              language?: string
                            }
                          }
                        }
                      }
                    | undefined
                  if (msgData?.message?.id) messageId = msgData.message.id
                  const artifact =
                    msgData?.message?.message_metadata?.canvas_artifact ??
                    msgData?.message?.metadata?.canvas_artifact
                  if (artifact?.content && onToolCall && onToolResult) {
                    const tcId: string = canvasToolCallId ?? `canvas-${messageId}`
                    canvasToolCallId = tcId
                    onToolCall(tcId, 'render_html', {
                      code: artifact.content,
                      title: artifact.title ?? '',
                      language: artifact.language ?? 'html'
                    })
                    onToolResult(tcId, {
                      success: true,
                      title: artifact.title ?? ''
                    })
                  }
                  break
                }
                case 'tool-call': {
                  const tc = event as Record<string, unknown>
                  const toolCallId = tc['toolCallId'] as string | undefined
                  const toolName = tc['toolName'] as string | undefined
                  const args = (tc['args'] ?? {}) as Record<string, unknown>
                  if (toolCallId && toolName) {
                    onToolCall?.(toolCallId, toolName, args)
                  }
                  break
                }
                case 'tool-result': {
                  const tr = event as Record<string, unknown>
                  const toolCallId = tr['toolCallId'] as string | undefined
                  const result = tr['result']
                  if (toolCallId !== undefined) {
                    onToolResult?.(toolCallId, result)
                  }
                  break
                }
                case 'interrupt':
                case 'data-interrupt':
                case 'human-in-the-loop': {
                  const d = (event['data'] ?? event) as Record<string, unknown>
                  onInterrupt?.(parseInterruptEvent(d, threadId))
                  break
                }
                case 'error': {
                  const msg = event['message'] as string | undefined
                  cleanup()
                  reject(new Error(`[chatApi] stream error: ${msg ?? 'unknown'}`))
                  return
                }
              }
              continue
            }

            // AI SDK Data Stream Protocol: `<CODE>:<JSON_VALUE>`
            const colonIdx = trimmed.indexOf(':')
            if (colonIdx === -1) continue
            const typeCode = trimmed.slice(0, colonIdx)
            const jsonValue = trimmed.slice(colonIdx + 1)

            switch (typeCode) {
              case '0': {
                const chunk2 = JSON.parse(jsonValue) as string
                if (typeof chunk2 === 'string' && chunk2) {
                  fullText += chunk2
                  onChunk(fullText)
                  await Promise.resolve()
                }
                break
              }
              case 'f': {
                const stepStart = JSON.parse(jsonValue) as Record<string, unknown>
                if (typeof stepStart['messageId'] === 'string') {
                  messageId = stepStart['messageId']
                }
                break
              }
              case '2': {
                const annotations = JSON.parse(jsonValue) as Array<Record<string, unknown>>
                for (const ann of annotations) {
                  if (ann['type'] === 'reasoning' || ann['type'] === 'thinking') {
                    const t =
                      (ann['text'] as string | undefined) ?? (ann['content'] as string | undefined)
                    if (t) {
                      fullReasoning += t
                      onReasoning?.(fullReasoning)
                      await Promise.resolve()
                    }
                  } else if (ann['type'] === 'interrupt' || ann['type'] === 'hitl') {
                    onInterrupt?.(parseInterruptEvent(ann as Record<string, unknown>, threadId))
                  }
                }
                break
              }
              case '3': {
                const errMsg = JSON.parse(jsonValue) as string
                cleanup()
                reject(new Error(`[chatApi] stream error: ${errMsg}`))
                return
              }
              case 'b': {
                const start = JSON.parse(jsonValue) as {
                  toolCallId: string
                  toolName: string
                }
                streamingToolCalls.set(start.toolCallId, {
                  toolName: start.toolName,
                  argsText: ''
                })
                onToolCall?.(start.toolCallId, start.toolName, {})
                break
              }
              case 'c': {
                const delta = JSON.parse(jsonValue) as {
                  toolCallId: string
                  argsTextDelta: string
                }
                const pending = streamingToolCalls.get(delta.toolCallId)
                if (pending) {
                  pending.argsText += delta.argsTextDelta
                  const partialArgs = tryParsePartialArgs(pending.argsText)
                  if (partialArgs) {
                    onToolCall?.(delta.toolCallId, pending.toolName, partialArgs)
                  }
                }
                break
              }
              case '9': {
                const toolCall = JSON.parse(jsonValue) as {
                  toolCallId: string
                  toolName: string
                  args: Record<string, unknown>
                }
                streamingToolCalls.delete(toolCall.toolCallId)
                onToolCall?.(toolCall.toolCallId, toolCall.toolName, toolCall.args)
                break
              }
              case 'a': {
                const toolResult = JSON.parse(jsonValue) as {
                  toolCallId: string
                  result: unknown
                }
                onToolResult?.(toolResult.toolCallId, toolResult.result)
                break
              }
            }
          } catch (parseErr) {
            if ((parseErr as Error).message.startsWith('[chatApi]')) {
              cleanup()
              reject(parseErr)
              return
            }
            // Skip unparseable lines
          }
        }
      })

      const unsubEnd = window.api.onStreamEnd(({ streamId: id }) => {
        if (id !== streamId) return
        const elapsedMs = Math.round(performance.now() - startedAt)
        logApi('info', 'stream:end', {
          path,
          streamId,
          elapsedMs,
          messageLength: fullText.length
        })
        cleanup()
        resolve({
          id: messageId,
          role: 'assistant',
          content: fullText,
          createdAt: new Date().toISOString()
        })
      })

      const unsubError = window.api.onStreamError(({ streamId: id, error }) => {
        if (id !== streamId) return
        const elapsedMs = Math.round(performance.now() - startedAt)
        logApi('error', 'stream:error', {
          path,
          streamId,
          elapsedMs,
          error
        })
        cleanup()
        if (signal?.aborted) {
          // Treat abort as a normal cancellation
          resolve({
            id: messageId,
            role: 'assistant',
            content: fullText,
            createdAt: new Date().toISOString()
          })
        } else {
          reject(new Error(`[chatApi] stream error: ${error}`))
        }
      })

      function cleanup() {
        unsubChunk()
        unsubEnd()
        unsubError()
      }

      // Handle abort signal
      signal?.addEventListener('abort', () => {
        cleanup()
        resolve({
          id: messageId,
          role: 'assistant',
          content: fullText,
          createdAt: new Date().toISOString()
        })
      })

      // Kick off the stream in main
      window.api
        .apiStream({ path, method: 'POST', body, streamId })
        .then(({ ok, status }) => {
          if (!ok) {
            logApi('error', 'stream:start-failed', {
              path,
              streamId,
              status
            })
            cleanup()
            reject(new Error(`[chatApi] ${status} ${path} — stream start failed`))
          }
        })
        .catch((err) => {
          logApi('error', 'stream:exception', {
            path,
            streamId,
            error: String(err)
          })
          cleanup()
          reject(err)
        })
    })
  }
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

function parseInterruptEvent(
  data: Record<string, unknown>,
  fallbackThreadId: string
): HitlInterrupt {
  const nested = data['interrupt'] as Record<string, unknown> | undefined

  const interruptId = (nested?.['interrupt_id'] ??
    data['interrupt_id'] ??
    data['id'] ??
    crypto.randomUUID()) as string

  const conversationId = (nested?.['conversation_id'] ??
    nested?.['thread_id'] ??
    data['conversation_id'] ??
    data['thread_id'] ??
    data['threadId'] ??
    fallbackThreadId) as string

  const rawRequests =
    ((nested?.['action_requests'] ?? data['action_requests']) as
      | Array<Record<string, unknown>>
      | undefined) ?? []

  const mapRequest = (r: Record<string, unknown>): HitlActionRequest => ({
    action: (r['action'] as string) ?? '',
    args: r['args'] as Record<string, unknown> | undefined,
    description: (r['description'] as string | null) ?? null,
    taskId: ((r['task_id'] ?? r['tool_call_id']) as string) ?? '',
    toolCallId: ((r['tool_call_id'] ?? r['task_id']) as string) ?? '',
    allowedDecisions: (r['allowed_decisions'] as string[] | null) ?? null
  })

  const actionRequests: HitlActionRequest[] =
    rawRequests.length > 0
      ? rawRequests.map(mapRequest)
      : [mapRequest(data)].filter((r) => r.action || r.taskId)

  return { interruptId, conversationId, actionRequests }
}

function tryParsePartialArgs(argsText: string): Record<string, unknown> | null {
  try {
    return JSON.parse(argsText) as Record<string, unknown>
  } catch {
    const match = argsText.match(/"code"\s*:\s*"((?:[^"\\]|\\.)*)/)
    if (match) {
      const rawCode = match[1]
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, '\r')
        .replace(/\\t/g, '\t')
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, '\\')
      return { code: rawCode }
    }
    return null
  }
}

function extractCodeBlockFromMarkdown(markdown: string): string | null {
  const fenceStart = markdown.indexOf('```')
  if (fenceStart === -1) return null
  const afterFence = markdown.indexOf('\n', fenceStart)
  if (afterFence === -1) return null
  const codeStart = afterFence + 1
  const closingFence = markdown.indexOf('```', codeStart)
  if (closingFence !== -1) return markdown.slice(codeStart, closingFence)
  return markdown.slice(codeStart)
}
