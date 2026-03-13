import { ElectronAPI } from '@electron-toolkit/preload'

export interface IpcResponse<T> {
  success: boolean
  data?: T
  error?: string
}

export interface AppApi {
  ping: () => Promise<IpcResponse<string>>
  launchPostman: () => Promise<IpcResponse<void>>
  exportExcel: (rows: Record<string, unknown>[]) => Promise<IpcResponse<string | null>>
}

export interface ElectronBridgeApi {
  app: AppApi
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: ElectronBridgeApi
  }
}
