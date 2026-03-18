// ─── Backend API types ────────────────────────────────────────────────────────

export type MessageRole = "user" | "assistant" | "system";

// ── Message (GET /ai/conversations/:id/messages — UIMessage format) ────────────

export interface BackendMessage {
  id: string;
  /** "user" | "assistant" | "tool" | etc. */
  role: string;
  content: string;
  parts?: Record<string, unknown>[];
  metadata?: Record<string, unknown>;
  messageMetadata?: Record<string, unknown>;
  /** Snake_case variant from Python backend REST responses */
  message_metadata?: Record<string, unknown>;
  createdAt: string; // ISO-8601
}

// ── Conversation ───────────────────────────────────────────────────────────────

/**
 * ThreadStatus is a local-UI concept only.
 * The backend does not persist archive state — archived threads are only
 * hidden in the sidebar, never deleted from the server.
 */
export type ThreadStatus = "regular" | "archived";

export interface BackendThread {
  id: string;
  createdAt: string; // ISO-8601
  updatedAt: string; // ISO-8601
  deletedAt?: string | null;
  ownerId?: string;
  title: string | null;
  personaPrompt?: string | null;
  planningModeEnabled?: boolean;
  messageCount?: number;
  /** Local-only — never sent to the backend. */
  status?: ThreadStatus;
}

// ── Request shapes ─────────────────────────────────────────────────────────────

export interface CreateThreadRequest {
  title?: string;
  personaPrompt?: string;
  planningModeEnabled?: boolean;
}

export interface UpdateThreadRequest {
  title?: string;
  personaPrompt?: string;
  planningModeEnabled?: boolean;
}

// ── HITL interrupt ─────────────────────────────────────────────────────────────

/** A single tool call awaiting user approval. */
export interface HitlActionRequest {
  action: string;
  args?: Record<string, unknown>;
  description?: string | null;
  taskId: string;
  toolCallId: string;
  allowedDecisions?: string[] | null;
}

/**
 * A pending Human-in-the-Loop interrupt received from the stream.
 * The agent has paused and is waiting for the user to approve or reject
 * one or more tool calls.
 */
export interface HitlInterrupt {
  interruptId: string;
  conversationId: string;
  actionRequests: HitlActionRequest[];
}

// ── Resume interrupt ───────────────────────────────────────────────────────────

export interface ResumeInterruptDecision {
  type: "approve" | "reject" | "edit";
  task_id?: string;
  action?: string;
  args?: Record<string, unknown>;
}

export interface ResumeInterruptRequest {
  threadId: string;
  interruptId: string;
  conversationId: string;
  decisions: ResumeInterruptDecision[];
}

// ── API Response wrappers ────────────────────────────────────────────────────────────

/** Standard envelope returned by every non-streaming endpoint */
export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
  error?: Record<string, unknown>;
}

/** Pagination metadata */
export interface PaginationMeta {
  total: number;
  perPage: number;
  currentPage: number;
  lastPage: number;
}

/** Paginated list wrapper */
export interface PaginatedList<T> {
  meta: PaginationMeta;
  items: T[];
}

// ── Typed response shapes ────────────────────────────────────────────────────────────

/** GET /ai/conversations */
export type GetConversationsResponse = ApiResponse<
  PaginatedList<BackendThread>
>;

/** POST /ai/conversations, PATCH /ai/conversations/:id */
export type ConversationResponse = ApiResponse<BackendThread>;

/** DELETE /ai/conversations/:id */
export type DeleteConversationResponse = ApiResponse<string>;

/** GET /ai/conversations/:id/messages */
export interface MessagesData {
  messages: BackendMessage[];
  total: number;
}
export type GetMessagesResponse = ApiResponse<MessagesData>;

/** POST /conversations/generate-title */
export interface GenerateTitleData {
  title: string;
}
export type GenerateTitleResponse = ApiResponse<GenerateTitleData>;

/** POST /ai/resume-interrupt */
export type ResumeInterruptResponse = ApiResponse<BackendMessage>;
