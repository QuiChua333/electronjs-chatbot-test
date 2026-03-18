import { ElectronAPI } from '@electron-toolkit/preload'

export interface IpcResponse<T = undefined> {
  success: boolean
  data?: T
  error?: string
}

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

export interface AppApi {
  ping: () => Promise<IpcResponse<string>>
  launchPostman: () => Promise<IpcResponse<void>>
  exportExcel: (rows: Record<string, unknown>[]) => Promise<IpcResponse<string | null>>
}

export interface ChatApi {
  getThreads: () => Promise<IpcResponse<BackendThread[]>>
  createThread: (data?: { title?: string }) => Promise<IpcResponse<BackendThread>>
  updateThread: (threadId: string, data: { title?: string }) => Promise<IpcResponse<BackendThread>>
  deleteThread: (threadId: string) => Promise<IpcResponse<void>>
  getMessages: (threadId: string) => Promise<IpcResponse<BackendMessage[]>>
  generateTitle: (message: string) => Promise<IpcResponse<string>>
  sendMessage: (threadId: string, messages: BackendMessage[]) => Promise<IpcResponse<StreamResult>>
  resumeInterrupt: (req: ResumeInterruptRequest) => Promise<IpcResponse<StreamResult>>
  onStreamChunk: (callback: (chunk: StreamChunk) => void) => void
  onInterrupt: (callback: (interrupt: HitlInterrupt) => void) => void
  onStatus: (callback: (label: string) => void) => void
  removeAllStreamListeners: () => void
  cancelStream: () => Promise<IpcResponse<void>>
}

export interface ElectronBridgeApi {
  app: AppApi
  chat: ChatApi
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: ElectronBridgeApi
  }
}
