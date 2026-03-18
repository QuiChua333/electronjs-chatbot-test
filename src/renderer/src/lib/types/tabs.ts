// ─── Tab-specific types ───────────────────────────────────────────────────────

import type { ApiResponse } from "./chat";

// ── Planning ──────────────────────────────────────────────────────────────────

export type TaskStatus = "pending" | "in_progress" | "completed" | "skipped";

export interface TaskPlan {
  id: string;
  conversationId: string;
  taskOrder: number;
  description: string;
  status: TaskStatus;
  taskMetadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface PlanningStatus {
  planningModeEnabled: boolean;
  totalTasks: number;
  pendingTasks: number;
  inProgressTasks: number;
  completedTasks: number;
  skippedTasks: number;
  progressPercentage: number;
  nextTask: TaskPlan | null;
}

// ── Documents ─────────────────────────────────────────────────────────────────

/** Document status: 1 = processing, 2 = ready, 3 = failed */
export type DocumentStatus = 1 | 2 | 3;

export interface Document {
  id: string;
  conversation_id: string;
  filename: string;
  file_type: string;
  status: DocumentStatus;
  upload_time: string;
}

export interface DocumentUploadResponse {
  document: Document;
  processing: {
    success: boolean;
    task_id: string;
    document_id: string;
    file_info: { valid: boolean; file_type: string; size_mb: number };
    estimated_processing_time: string;
    message: string;
  };
}

export interface DocumentListResponse {
  documents: Document[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface DocumentTaskStatus {
  task_id: string;
  status: string; // PENDING | STARTED | SUCCESS | FAILURE | UNKNOWN
  success?: boolean;
  document_id?: string;
  message?: string;
  info?: { current?: number; total?: number; message?: string };
}

// ── Providers ─────────────────────────────────────────────────────────────────

export type ProviderType = "gemini" | "openai" | "anthropic";

export interface Provider {
  id: string;
  provider_type: ProviderType;
  is_default: boolean;
  created_at: string;
  provider_metadata: Record<string, unknown>;
  key_preview: string;
}

export interface ProviderCreateRequest {
  provider_type: ProviderType;
  api_key: string;
  is_default?: boolean;
  provider_metadata?: Record<string, unknown>;
}

// ── Model Config ──────────────────────────────────────────────────────────────

export type AgentKey = "chat" | "rag" | "search" | "planning";

export interface AgentModelConfig {
  provider: string;
  model: string;
  temperature: number;
}

export type ModelConfigMap = Partial<Record<AgentKey, AgentModelConfig>>;

// ── MCP ───────────────────────────────────────────────────────────────────────

export interface McpServer {
  name: string;
  transport: string;
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  url?: string | null;
  headers?: Record<string, string> | null;
  enabled: boolean;
  description?: string;
}

export interface McpServerCreateRequest {
  name: string;
  transport: string;
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  url?: string | null;
  headers?: Record<string, string> | null;
  enabled?: boolean;
  description?: string;
}

export interface McpServerFromUrlRequest {
  url: string;
  name?: string;
  description?: string;
  enabled?: boolean;
}

export interface McpTool {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
  serverName?: string;
}

export interface McpToolExecutionResult {
  success: boolean;
  result: unknown;
  error: string | null;
  executionTime: number;
  toolName: string;
  serverName: string;
}

// ── Skills ────────────────────────────────────────────────────────────────────

export interface Skill {
  name: string;
  description: string;
  enabled: boolean;
  folderPath: string;
}

export interface SkillDetail extends Skill {
  content: string;
}

export interface SkillsListResponse {
  skills: Skill[];
  totalCount: number;
  enabledCount: number;
}

// ── API Response aliases ──────────────────────────────────────────────────────

export type TaskPlanResponse = ApiResponse<TaskPlan[]>;
export type PlanningStatusResponse = ApiResponse<PlanningStatus>;
export type ProviderListResponse = ApiResponse<Provider[]>;
export type ModelConfigResponse = ApiResponse<ModelConfigMap>;
export type McpServerListResponse = ApiResponse<McpServer[]>;
export type McpToolListResponse = ApiResponse<McpTool[]>;
export type SkillsResponse = ApiResponse<SkillsListResponse>;
export type SkillDetailResponse = ApiResponse<SkillDetail>;
