/**
 * tabs-api.ts  (Electron renderer)
 *
 * Mirrors lib/api/tabs-api.ts from the Next.js source, but all HTTP calls go
 * through the IPC bridge instead of using fetch() directly.
 *
 *   regular requests  → window.electronAPI.apiFetch()
 *   multipart upload  → window.electronAPI.apiUpload() (file → ArrayBuffer)
 *
 * No base URL or access-token needed; the main process injects them.
 */

import type {
  TaskPlan,
  PlanningStatus,
  Document,
  DocumentUploadResponse,
  DocumentListResponse,
  DocumentTaskStatus,
  Provider,
  ProviderCreateRequest,
  ProviderType,
  ModelConfigMap,
  McpServer,
  McpServerCreateRequest,
  McpServerFromUrlRequest,
  McpTool,
  McpToolExecutionResult,
  Skill,
  SkillDetail,
  SkillsListResponse
} from '@/lib/types/tabs'

const SHOULD_LOG_API = import.meta.env.DEV

function logApi(level: 'info' | 'error', message: string, data?: Record<string, unknown>): void {
  if (!SHOULD_LOG_API) return
  const logger = level === 'error' ? console.error : console.info
  if (data) {
    logger(`[tabsApi] ${message}`, data)
    return
  }
  logger(`[tabsApi] ${message}`)
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

function safeArray<T>(val: unknown): T[] {
  return Array.isArray(val) ? val : []
}

async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  const method = init?.method ?? 'GET'
  const body = init?.body as string | undefined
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
    throw new Error(`[tabsApi] ${result.status} ${path} — ${result.body}`)
  }

  return new Response(result.body, { status: result.status })
}

// ─── API surface ───────────────────────────────────────────────────────────────

export const tabsApi = {
  // ── Planning ────────────────────────────────────────────────────────────

  async getPlanningStatus(conversationId: string): Promise<PlanningStatus> {
    const res = await apiFetch(`/conversations/${conversationId}/planning-status`)
    const json = await res.json()
    return (json?.data ?? json) as PlanningStatus
  },

  async getTaskPlans(conversationId: string, includeCompleted = true): Promise<TaskPlan[]> {
    const res = await apiFetch(
      `/conversations/${conversationId}/task-plans?include_completed=${includeCompleted}`
    )
    const json = await res.json()
    return safeArray<TaskPlan>(json?.data ?? json)
  },

  async generateTaskPlan(conversationId: string, userMessage: string): Promise<TaskPlan[]> {
    const res = await apiFetch(`/conversations/${conversationId}/task-plans`, {
      method: 'POST',
      body: JSON.stringify({ userMessage })
    })
    const json = await res.json()
    return safeArray<TaskPlan>(json?.data ?? json)
  },

  async createManualTasks(conversationId: string, taskDescriptions: string[]): Promise<TaskPlan[]> {
    const res = await apiFetch(`/conversations/${conversationId}/task-plans/manual`, {
      method: 'POST',
      body: JSON.stringify({ taskDescriptions })
    })
    const json = await res.json()
    return safeArray<TaskPlan>(json?.data ?? json)
  },

  async updateTaskPlan(
    taskId: string,
    data: Partial<Pick<TaskPlan, 'description' | 'status' | 'taskMetadata' | 'completedAt'>>
  ): Promise<TaskPlan> {
    const res = await apiFetch(`/task-plans/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    })
    const json = await res.json()
    return (json?.data ?? json) as TaskPlan
  },

  async completeTask(taskId: string): Promise<void> {
    await apiFetch(`/task-plans/${taskId}/complete`, { method: 'POST' })
  },

  async deleteTask(taskId: string): Promise<void> {
    await apiFetch(`/task-plans/${taskId}`, { method: 'DELETE' })
  },

  // ── Documents ───────────────────────────────────────────────────────────

  /**
   * Upload a document via IPC multipart proxy.
   * Converts the File to an ArrayBuffer so it can be serialised over IPC.
   */
  async uploadDocument(conversationId: string, file: File): Promise<DocumentUploadResponse> {
    const startedAt = performance.now()
    const fileBuffer = await file.arrayBuffer()
    logApi('info', 'upload:request', {
      path: '/documents/upload',
      fileName: file.name,
      fileSize: file.size,
      fileType: file.type || 'application/octet-stream',
      conversationId
    })

    const result = await window.api.apiUpload({
      path: '/documents/upload',
      fileName: file.name,
      fileBuffer,
      fileType: file.type || 'application/octet-stream',
      fields: { conversation_id: conversationId }
    })

    const elapsedMs = Math.round(performance.now() - startedAt)
    logApi(result.ok ? 'info' : 'error', 'upload:response', {
      path: '/documents/upload',
      status: result.status,
      ok: result.ok,
      elapsedMs
    })

    if (!result.ok) {
      throw new Error(`[tabsApi] ${result.status} /documents/upload — ${result.body}`)
    }

    const json = JSON.parse(result.body)
    return (json?.data ?? json) as DocumentUploadResponse
  },

  async getDocuments(
    conversationId: string,
    page = 1,
    pageSize = 20
  ): Promise<DocumentListResponse> {
    const res = await apiFetch(
      `/documents/conversation/${conversationId}?page=${page}&page_size=${pageSize}`
    )
    return res.json() as Promise<DocumentListResponse>
  },

  async getDocument(documentId: string): Promise<Document> {
    const res = await apiFetch(`/documents/${documentId}`)
    return res.json() as Promise<Document>
  },

  async updateDocument(
    documentId: string,
    data: Partial<Pick<Document, 'filename' | 'file_type' | 'status'>>
  ): Promise<Document> {
    const res = await apiFetch(`/documents/${documentId}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    })
    return res.json() as Promise<Document>
  },

  async deleteDocument(documentId: string): Promise<void> {
    await apiFetch(`/documents/${documentId}`, { method: 'DELETE' })
  },

  async getDocumentTaskStatus(taskId: string): Promise<DocumentTaskStatus> {
    const res = await apiFetch(`/documents/task/${taskId}`)
    return res.json() as Promise<DocumentTaskStatus>
  },

  // ── Providers ───────────────────────────────────────────────────────────

  async getProviders(): Promise<Provider[]> {
    const res = await apiFetch('/providers')
    const json = await res.json()
    return safeArray<Provider>(json?.data ?? json)
  },

  async createProvider(data: ProviderCreateRequest): Promise<Provider> {
    const res = await apiFetch('/providers', {
      method: 'POST',
      body: JSON.stringify(data)
    })
    const json = await res.json()
    return (json?.data ?? json) as Provider
  },

  async deleteProvider(providerType: ProviderType): Promise<void> {
    await apiFetch(`/providers/${providerType}`, { method: 'DELETE' })
  },

  async validateProvider(providerType: ProviderType): Promise<Record<string, unknown>> {
    const res = await apiFetch(`/providers/${providerType}/validate`, {
      method: 'POST'
    })
    const json = await res.json()
    return (json?.data ?? json) as Record<string, unknown>
  },

  async getProviderModels(providerType: ProviderType): Promise<string[]> {
    const res = await apiFetch(`/providers/${providerType}/models`)
    const json = await res.json()
    return safeArray<string>(json?.data ?? json)
  },

  // ── Model Config ─────────────────────────────────────────────────────────

  async getModelConfig(): Promise<ModelConfigMap> {
    const res = await apiFetch('/model-config')
    const json = await res.json()
    const data = json?.data ?? json
    return (typeof data === 'object' && data !== null ? data : {}) as ModelConfigMap
  },

  async updateModelConfig(config: ModelConfigMap): Promise<ModelConfigMap> {
    const res = await apiFetch('/model-config', {
      method: 'PATCH',
      body: JSON.stringify(config)
    })
    const json = await res.json()
    const data = json?.data ?? json
    return (typeof data === 'object' && data !== null ? data : {}) as ModelConfigMap
  },

  async resetModelConfig(): Promise<ModelConfigMap> {
    const res = await apiFetch('/model-config/reset', { method: 'POST' })
    const json = await res.json()
    const data = json?.data ?? json
    return (typeof data === 'object' && data !== null ? data : {}) as ModelConfigMap
  },

  // ── MCP ──────────────────────────────────────────────────────────────────

  async getMcpServers(): Promise<McpServer[]> {
    const res = await apiFetch('/mcp/servers')
    const json = await res.json()
    return safeArray<McpServer>(json?.data ?? json)
  },

  async getMcpServer(serverName: string): Promise<McpServer> {
    const res = await apiFetch(`/mcp/servers/${serverName}`)
    const json = await res.json()
    return (json?.data ?? json) as McpServer
  },

  async createMcpServer(data: McpServerCreateRequest): Promise<McpServer> {
    const res = await apiFetch('/mcp/servers', {
      method: 'POST',
      body: JSON.stringify(data)
    })
    const json = await res.json()
    return (json?.data ?? json) as McpServer
  },

  async createMcpServerFromUrl(data: McpServerFromUrlRequest): Promise<McpServer> {
    const res = await apiFetch('/mcp/servers/from-url', {
      method: 'POST',
      body: JSON.stringify(data)
    })
    const json = await res.json()
    return (json?.data ?? json) as McpServer
  },

  async deleteMcpServer(serverName: string): Promise<void> {
    await apiFetch(`/mcp/servers/${serverName}`, { method: 'DELETE' })
  },

  async toggleMcpServer(serverName: string, enabled: boolean): Promise<void> {
    await apiFetch(`/mcp/servers/${serverName}/toggle?enabled=${enabled}`, {
      method: 'PATCH'
    })
  },

  async getMcpTools(serverName?: string): Promise<McpTool[]> {
    const query = serverName ? `?server_name=${serverName}` : ''
    const res = await apiFetch(`/mcp/tools${query}`)
    const json = await res.json()
    return safeArray<McpTool>(json?.data ?? json)
  },

  async executeMcpTool(
    toolName: string,
    args: Record<string, unknown> = {}
  ): Promise<McpToolExecutionResult> {
    const res = await apiFetch(`/mcp/tools/${toolName}/execute`, {
      method: 'POST',
      body: JSON.stringify({ arguments: args })
    })
    const json = await res.json()
    return (json?.data ?? json) as McpToolExecutionResult
  },

  // ── Skills ───────────────────────────────────────────────────────────────

  async getSkills(): Promise<SkillsListResponse> {
    const res = await apiFetch('/skills')
    const json = await res.json()
    const data = json?.data ?? json
    return {
      skills: safeArray<Skill>(data?.skills),
      totalCount: data?.totalCount ?? 0,
      enabledCount: data?.enabledCount ?? 0
    }
  },

  async getSkill(name: string): Promise<SkillDetail> {
    const res = await apiFetch(`/skills/${name}`)
    const json = await res.json()
    const data = json?.data ?? json
    return { ...data, content: data?.content ?? '' } as SkillDetail
  },

  async toggleSkill(name: string, enabled: boolean): Promise<void> {
    await apiFetch(`/skills/${name}/toggle?enabled=${enabled}`, {
      method: 'PATCH'
    })
  },

  async reloadSkills(): Promise<SkillsListResponse> {
    const res = await apiFetch('/skills/reload', { method: 'POST' })
    const json = await res.json()
    const data = json?.data ?? json
    return {
      skills: safeArray<Skill>(data?.skills),
      totalCount: data?.totalCount ?? 0,
      enabledCount: data?.enabledCount ?? 0
    }
  }
}
