import { ipcMain } from 'electron'
import { AppService } from '../services/app.service.js'

export function registerAppHandlers(): void {
  ipcMain.handle('app:ping', async () => {
    try {
      const pong = await AppService.ping()
      return { success: true, data: pong }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return { success: false, error: message }
    }
  })

  ipcMain.handle('app:launch-postman', async () => {
    try {
      await AppService.launchPostman()
      return { success: true }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return { success: false, error: message }
    }
  })

  ipcMain.handle('app:export-excel', async (_event, rows: Record<string, unknown>[]) => {
    try {
      const filePath = await AppService.exportExcel(rows)
      return { success: true, data: filePath }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      return { success: false, error: message }
    }
  })
}
