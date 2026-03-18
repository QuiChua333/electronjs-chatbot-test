import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import {
  ChatService,
  type BackendMessage,
  type ResumeInterruptRequest
} from '../services/chat.service'

export function registerChatHandlers(): void {
  ipcMain.handle('chat:get-threads', async () => {
    try {
      const threads = await ChatService.getThreads()
      return { success: true, data: threads }
    } catch (error) {
      return { success: false, error: (error as Error).message }
    }
  })

  ipcMain.handle('chat:create-thread', async (_event, data?: { title?: string }) => {
    try {
      const thread = await ChatService.createThread(data)
      return { success: true, data: thread }
    } catch (error) {
      return { success: false, error: (error as Error).message }
    }
  })

  ipcMain.handle(
    'chat:update-thread',
    async (_event, threadId: string, data: { title?: string }) => {
      try {
        const thread = await ChatService.updateThread(threadId, data)
        return { success: true, data: thread }
      } catch (error) {
        return { success: false, error: (error as Error).message }
      }
    }
  )

  ipcMain.handle('chat:delete-thread', async (_event, threadId: string) => {
    try {
      await ChatService.deleteThread(threadId)
      return { success: true }
    } catch (error) {
      return { success: false, error: (error as Error).message }
    }
  })

  ipcMain.handle('chat:get-messages', async (_event, threadId: string) => {
    try {
      const messages = await ChatService.getMessages(threadId)
      return { success: true, data: messages }
    } catch (error) {
      return { success: false, error: (error as Error).message }
    }
  })

  ipcMain.handle('chat:generate-title', async (_event, message: string) => {
    try {
      const title = await ChatService.generateTitle(message)
      return { success: true, data: title }
    } catch (error) {
      return { success: false, error: (error as Error).message }
    }
  })

  ipcMain.handle(
    'chat:send-message',
    async (event: IpcMainInvokeEvent, threadId: string, messages: BackendMessage[]) => {
      try {
        const result = await ChatService.sendMessage(
          threadId,
          messages,
          (chunk) => {
            console.log(`[Controller] chunk → type=${chunk.type} len=${chunk.data.length}`)
            event.sender.send('chat:stream-chunk', chunk)
          },
          (interrupt) => {
            console.log(`[Controller] interrupt → ${interrupt.interruptId}`)
            event.sender.send('chat:interrupt', interrupt)
          },
          (label) => {
            event.sender.send('chat:status', label)
          }
        )
        event.sender.send('chat:stream-end', result)
        return { success: true, data: result }
      } catch (error) {
        if ((error as Error).name === 'AbortError') {
          return { success: false, error: 'cancelled' }
        }
        event.sender.send('chat:stream-error', { message: (error as Error).message })
        return { success: false, error: (error as Error).message }
      }
    }
  )

  ipcMain.handle(
    'chat:resume-interrupt',
    async (event: IpcMainInvokeEvent, req: ResumeInterruptRequest) => {
      try {
        const result = await ChatService.resumeInterruptStream(
          req,
          (chunk) => {
            event.sender.send('chat:stream-chunk', chunk)
          },
          (interrupt) => {
            event.sender.send('chat:interrupt', interrupt)
          },
          (label) => {
            event.sender.send('chat:status', label)
          }
        )
        event.sender.send('chat:stream-end', result)
        return { success: true, data: result }
      } catch (error) {
        if ((error as Error).name === 'AbortError') {
          return { success: false, error: 'cancelled' }
        }
        event.sender.send('chat:stream-error', { message: (error as Error).message })
        return { success: false, error: (error as Error).message }
      }
    }
  )

  ipcMain.handle('chat:cancel-stream', async () => {
    ChatService.cancelStream()
    return { success: true }
  })
}
