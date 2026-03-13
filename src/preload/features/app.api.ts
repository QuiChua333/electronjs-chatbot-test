import { ipcRenderer } from 'electron'

export const appApi = {
  ping: () => ipcRenderer.invoke('app:ping'),
  launchPostman: () => ipcRenderer.invoke('app:launch-postman'),
  exportExcel: (rows: Record<string, unknown>[]) => ipcRenderer.invoke('app:export-excel', rows)
}
