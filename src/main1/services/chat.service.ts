/**
 * chat.service.ts — HTTP client for the AI chat backend
 *
 * Runs in the main process. Handles all HTTP requests and SSE streaming.
 */

import { BACKEND_URL, ACCESS_TOKEN } from '../config'

// ── Types ───────────────────────────────────────────────────────────────────────

export interface BackendThread {
  id: string
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
  ownerId?: string
  title: string | null
  status?: 'regular' | 'archived'
  messageCount?: number
}

export interface BackendMessage {
  id: string
  role: string
  content: string
  parts?: Record<string, unknown>[]
  metadata?: Record<string, unknown>
  createdAt: string
}

export interface StreamChunk {
  type: 'text' | 'reasoning'
  data: string
}

export interface StreamResult {
  messageId: string
  content: string
}

export interface HitlActionRequest {
  action: string
  args?: Record<string, unknown>
  description?: string | null
  taskId: string
  toolCallId: string
  allowedDecisions?: string[] | null
}

export interface HitlInterrupt {
  interruptId: string
  conversationId: string
  actionRequests: HitlActionRequest[]
}

export interface ResumeInterruptDecision {
  type: 'approve' | 'reject' | 'edit'
  task_id?: string
  action?: string
  args?: Record<string, unknown>
}

export interface ResumeInterruptRequest {
  threadId: string
  interruptId: string
  conversationId: string
  decisions: ResumeInterruptDecision[]
}

// ── Helpers ─────────────────────────────────────────────────────────────────────

const baseUrl = (): string => BACKEND_URL.replace(/\/$/, '')

async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  const method = init?.method ?? 'GET'
  console.log(`[ChatService] → ${method} ${baseUrl()}${path}`)

  const res = await fetch(`${baseUrl()}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ACCESS_TOKEN}`,
      ...init?.headers
    }
  })

  if (!res.ok) {
    const body = await res.text().catch(() => res.statusText)
    console.error(`[ChatService] ✗ ${res.status} ${path} — ${body}`)
    throw new Error(`[ChatService] ${res.status} ${path} — ${body}`)
  }

  console.log(`[ChatService] ✓ ${res.status} ${path}`)
  return res
}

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

// ── Active stream abort controller ──────────────────────────────────────────────

let activeAbortController: AbortController | null = null

// ── Stream reader ────────────────────────────────────────────────────────────────

async function readStream(
  res: Response,
  threadId: string,
  onChunk: (chunk: StreamChunk) => void,
  onInterrupt?: (interrupt: HitlInterrupt) => void,
  onStatus?: (label: string) => void
): Promise<StreamResult> {
  if (!res.body) throw new Error('[ChatService] Response body is empty')

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let fullText = ''
  let fullReasoning = ''
  let messageId = `asst-${Date.now()}`

  const processLine = (trimmed: string): void => {
    console.log(`[ChatService] raw: ${trimmed}`)
    try {
      // ── Format 1: SSE JSON → data: {"type":"...","delta":"..."}
      if (trimmed.startsWith('data:')) {
        const jsonStr = trimmed.slice(5).trim()
        if (!jsonStr || jsonStr === '[DONE]') return

        const ev = JSON.parse(jsonStr) as Record<string, unknown>
        const type = ev['type'] as string | undefined

        switch (type) {
          case 'text-delta': {
            const delta = ev['delta'] as string | undefined
            if (delta) { fullText += delta; onChunk({ type: 'text', data: fullText }) }
            break
          }
          case 'text':
          case 'message': {
            const content = (ev['content'] as string | undefined) ?? (ev['text'] as string | undefined)
            if (content) { fullText = content; onChunk({ type: 'text', data: fullText }) }
            break
          }
          case 'start': {
            const mid = ev['messageId'] as string | undefined
            if (mid) messageId = mid
            break
          }
          case 'data-assistant-message': {
            const msgData = ev['data'] as { message?: { id?: string } } | undefined
            if (msgData?.message?.id) messageId = msgData.message.id
            break
          }
          case 'data-agent-selected': {
            const agentData = ev['data'] as { agent?: string } | undefined
            const agentName = agentData?.agent ?? 'agent'
            const label = agentName.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
            onStatus?.(label)
            break
          }
          case 'thinking-delta':
          case 'reasoning-delta': {
            const delta = ev['delta'] as string | undefined
            if (delta) { fullReasoning += delta; onChunk({ type: 'reasoning', data: fullReasoning }) }
            break
          }
          case 'thinking':
          case 'reasoning': {
            const t = (ev['text'] as string | undefined) ?? (ev['content'] as string | undefined)
            if (t) { fullReasoning += t; onChunk({ type: 'reasoning', data: fullReasoning }) }
            break
          }
          case 'interrupt':
          case 'data-interrupt':
          case 'human-in-the-loop': {
            const d = (ev['data'] ?? ev) as Record<string, unknown>
            onInterrupt?.(parseInterruptEvent(d, threadId))
            break
          }
          case 'error': {
            const msg = ev['message'] as string | undefined
            throw new Error(`[ChatService] stream error: ${msg ?? 'unknown'}`)
          }
        }
        return
      }

      // ── Format 2: AI SDK Data Stream Protocol → 0:"chunk"
      const colonIdx = trimmed.indexOf(':')
      if (colonIdx === -1) return

      const typeCode = trimmed.slice(0, colonIdx)
      const jsonValue = trimmed.slice(colonIdx + 1)

      switch (typeCode) {
        case '0': {
          const chunk = JSON.parse(jsonValue) as string
          if (typeof chunk === 'string' && chunk) { fullText += chunk; onChunk({ type: 'text', data: fullText }) }
          break
        }
        case 'f': {
          const stepStart = JSON.parse(jsonValue) as Record<string, unknown>
          if (typeof stepStart['messageId'] === 'string') messageId = stepStart['messageId']
          break
        }
        case '2': {
          const annotations = JSON.parse(jsonValue) as Array<Record<string, unknown>>
          for (const ann of annotations) {
            if (ann['type'] === 'reasoning' || ann['type'] === 'thinking') {
              const t = (ann['text'] as string | undefined) ?? (ann['content'] as string | undefined)
              if (t) { fullReasoning += t; onChunk({ type: 'reasoning', data: fullReasoning }) }
            } else if (ann['type'] === 'interrupt' || ann['type'] === 'hitl') {
              onInterrupt?.(parseInterruptEvent(ann, threadId))
            }
          }
          break
        }
        case '3': {
          const errMsg = JSON.parse(jsonValue) as string
          throw new Error(`[ChatService] stream error: ${errMsg}`)
        }
      }
    } catch (parseErr) {
      if ((parseErr as Error).message.startsWith('[ChatService]')) throw parseErr
    }
  }

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        const trimmed = line.trim()
        if (trimmed) processLine(trimmed)
      }
    }

    // Flush remaining buffer (data arrived without trailing newline)
    const remaining = buffer.trim()
    if (remaining) processLine(remaining)
  } finally {
    reader.releaseLock()
    activeAbortController = null
    console.log(`[ChatService] ✓ stream end — ${fullText.length} chars`)
  }

  return { messageId, content: fullText }
}

// ── Service ─────────────────────────────────────────────────────────────────────

export class ChatService {
  // ── Threads ─────────────────────────────────────────────────────────────────

  static async getThreads(): Promise<BackendThread[]> {
    const res = await apiFetch('/ai/conversations?page=1&limit=100')
    const json = await res.json()
    return json.data?.items ?? []
  }

  static async createThread(data: { title?: string } = {}): Promise<BackendThread> {
    const res = await apiFetch('/ai/conversations', {
      method: 'POST',
      body: JSON.stringify({ title: 'New Chat', ...data })
    })
    const json = await res.json()
    return json.data
  }

  static async updateThread(threadId: string, data: { title?: string }): Promise<BackendThread> {
    const res = await apiFetch(`/ai/conversations/${threadId}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    })
    const json = await res.json()
    return json.data
  }

  static async deleteThread(threadId: string): Promise<void> {
    await apiFetch(`/ai/conversations/${threadId}`, { method: 'DELETE' })
  }

  // ── Messages ────────────────────────────────────────────────────────────────

  static async getMessages(threadId: string): Promise<BackendMessage[]> {
    const res = await apiFetch(`/ai/conversations/${threadId}/messages`)
    const json = await res.json()
    return json.data?.messages ?? []
  }

  // ── Title generation ────────────────────────────────────────────────────────

  static async generateTitle(message: string): Promise<string> {
    const res = await apiFetch('/conversations/generate-title', {
      method: 'POST',
      body: JSON.stringify({ message })
    })
    const json = await res.json()
    return json.data?.title ?? 'New Chat'
  }

  // ── Streaming chat ──────────────────────────────────────────────────────────

  static async sendMessage(
    threadId: string,
    messages: BackendMessage[],
    onChunk: (chunk: StreamChunk) => void,
    onInterrupt?: (interrupt: HitlInterrupt) => void,
    onStatus?: (label: string) => void
  ): Promise<StreamResult> {
    const ac = new AbortController()
    activeAbortController = ac

    console.log(`[ChatService] → POST /api/chat/${threadId} (stream)`)
    const res = await fetch(`${baseUrl()}/api/chat/${threadId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ACCESS_TOKEN}`
      },
      body: JSON.stringify({ messages }),
      signal: ac.signal
    })

    if (!res.ok) {
      const body = await res.text().catch(() => res.statusText)
      console.error(`[ChatService] ✗ ${res.status} sendMessage — ${body}`)
      throw new Error(`[ChatService] ${res.status} sendMessage — ${body}`)
    }

    return readStream(res, threadId, onChunk, onInterrupt, onStatus)
  }

  // ── Resume interrupt ─────────────────────────────────────────────────────────

  static async resumeInterruptStream(
    req: ResumeInterruptRequest,
    onChunk: (chunk: StreamChunk) => void,
    onInterrupt?: (interrupt: HitlInterrupt) => void,
    onStatus?: (label: string) => void
  ): Promise<StreamResult> {
    const ac = new AbortController()
    activeAbortController = ac

    console.log(`[ChatService] → POST /ai/resume-interrupt (stream)`)
    const res = await fetch(`${baseUrl()}/ai/resume-interrupt`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ACCESS_TOKEN}`
      },
      body: JSON.stringify(req),
      signal: ac.signal
    })

    if (!res.ok) {
      const body = await res.text().catch(() => res.statusText)
      console.error(`[ChatService] ✗ ${res.status} resumeInterrupt — ${body}`)
      throw new Error(`[ChatService] ${res.status} resumeInterrupt — ${body}`)
    }

    return readStream(res, req.threadId, onChunk, onInterrupt, onStatus)
  }

  // ── Cancel ────────────────────────────────────────────────────────────────────

  static cancelStream(): void {
    activeAbortController?.abort()
    activeAbortController = null
  }
}
