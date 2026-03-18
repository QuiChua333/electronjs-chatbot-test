// ── Backend API types ────────────────────────────────────────────────────────

export type MessageRole = 'user' | 'assistant' | 'system'

export interface BackendMessage {
  id: string
  role: string
  content: string
  parts?: Record<string, unknown>[]
  metadata?: Record<string, unknown>
  messageMetadata?: Record<string, unknown>
  message_metadata?: Record<string, unknown>
  createdAt: string
}

export interface BackendThread {
  id: string
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
  ownerId?: string
  title: string | null
  personaPrompt?: string | null
  messageCount?: number
  status?: 'regular' | 'archived'
}

// ── Request shapes ──────────────────────────────────────────────────────────

export interface CreateThreadRequest {
  title?: string
  personaPrompt?: string
}

export interface UpdateThreadRequest {
  title?: string
  personaPrompt?: string
}

// ── API response wrappers ───────────────────────────────────────────────────

export interface ApiResponse<T> {
  success: boolean
  message?: string
  data: T
  error?: Record<string, unknown>
}

export interface PaginatedList<T> {
  meta: { total: number; perPage: number; currentPage: number; lastPage: number }
  items: T[]
}

export type GetConversationsResponse = ApiResponse<PaginatedList<BackendThread>>
export type ConversationResponse = ApiResponse<BackendThread>
export type GetMessagesResponse = ApiResponse<{ messages: BackendMessage[]; total: number }>
export type GenerateTitleResponse = ApiResponse<{ title: string }>

// ── HITL (Human-in-the-Loop) ────────────────────────────────────────────────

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
