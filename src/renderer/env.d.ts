/// <reference types="electron-vite/node" />
import type { ElectronBridgeAPI } from '../shared/electron-bridge'

declare global {
  interface Window {
    api: ElectronBridgeAPI
  }
}
