import { ipcRenderer } from 'electron'

interface BackendMessage {
  id: string
  role: string
  content: string
  parts?: Record<string, unknown>[]
  metadata?: Record<string, unknown>
  createdAt: string
}

interface StreamChunk {
  type: 'text' | 'reasoning'
  data: string
}

interface HitlInterrupt {
  interruptId: string
  conversationId: string
  actionRequests: Array<{
    action: string
    args?: Record<string, unknown>
    description?: string | null
    taskId: string
    toolCallId: string
    allowedDecisions?: string[] | null
  }>
}

interface ResumeInterruptRequest {
  threadId: string
  interruptId: string
  conversationId: string
  decisions: Array<{
    type: 'approve' | 'reject' | 'edit'
    task_id?: string
    action?: string
    args?: Record<string, unknown>
  }>
}

export const chatApi = {
  getThreads: () => ipcRenderer.invoke('chat:get-threads'),

  createThread: (data?: { title?: string }) => ipcRenderer.invoke('chat:create-thread', data),

  updateThread: (threadId: string, data: { title?: string }) =>
    ipcRenderer.invoke('chat:update-thread', threadId, data),

  deleteThread: (threadId: string) => ipcRenderer.invoke('chat:delete-thread', threadId),

  getMessages: (threadId: string) => ipcRenderer.invoke('chat:get-messages', threadId),

  generateTitle: (message: string) => ipcRenderer.invoke('chat:generate-title', message),

  sendMessage: (threadId: string, messages: BackendMessage[]) =>
    ipcRenderer.invoke('chat:send-message', threadId, messages),

  resumeInterrupt: (req: ResumeInterruptRequest) =>
    ipcRenderer.invoke('chat:resume-interrupt', req),

  onStreamChunk: (callback: (chunk: StreamChunk) => void): void => {
    ipcRenderer.on('chat:stream-chunk', (_event, chunk: StreamChunk) => callback(chunk))
  },

  onInterrupt: (callback: (interrupt: HitlInterrupt) => void): void => {
    ipcRenderer.on('chat:interrupt', (_event, interrupt: HitlInterrupt) => callback(interrupt))
  },

  onStatus: (callback: (label: string) => void): void => {
    ipcRenderer.on('chat:status', (_event, label: string) => callback(label))
  },

  removeAllStreamListeners: (): void => {
    ipcRenderer.removeAllListeners('chat:stream-chunk')
    ipcRenderer.removeAllListeners('chat:stream-end')
    ipcRenderer.removeAllListeners('chat:stream-error')
    ipcRenderer.removeAllListeners('chat:interrupt')
    ipcRenderer.removeAllListeners('chat:status')
  },

  cancelStream: () => ipcRenderer.invoke('chat:cancel-stream')
}
