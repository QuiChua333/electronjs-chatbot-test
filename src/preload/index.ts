/**
 * Preload Script
 *
 * Exposes `window.electronAPI` to the renderer process via contextBridge.
 * All methods communicate with the main process through IPC.
 */

import { contextBridge, ipcRenderer } from 'electron'
import type { ElectronBridgeAPI } from '../shared/electron-bridge'

const api: ElectronBridgeAPI = {
  apiFetch: (args) => ipcRenderer.invoke('api:fetch', args),

  apiStream: (args) => ipcRenderer.invoke('api:stream', args),

  onStreamChunk: (callback) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      data: { streamId: string; chunk: string }
    ) => callback(data)
    ipcRenderer.on('api:stream-chunk', handler)
    return () => ipcRenderer.removeListener('api:stream-chunk', handler)
  },

  onStreamEnd: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, data: { streamId: string }) =>
      callback(data)
    ipcRenderer.on('api:stream-end', handler)
    return () => ipcRenderer.removeListener('api:stream-end', handler)
  },

  onStreamError: (callback) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      data: { streamId: string; error: string }
    ) => callback(data)
    ipcRenderer.on('api:stream-error', handler)
    return () => ipcRenderer.removeListener('api:stream-error', handler)
  },

  apiUpload: (args) => ipcRenderer.invoke('api:upload', args),

  getConfig: () => ipcRenderer.invoke('config:get')
}

contextBridge.exposeInMainWorld('api', api)
