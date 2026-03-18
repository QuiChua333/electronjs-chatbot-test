export interface ElectronBridgeAPI {
  apiFetch(args: {
    path: string
    method?: string
    body?: string
    headers?: Record<string, string>
  }): Promise<{ status: number; ok: boolean; body: string }>

  apiStream(args: {
    path: string
    method?: string
    body?: string
    streamId: string
  }): Promise<{ ok: boolean; status: number }>

  onStreamChunk(callback: (data: { streamId: string; chunk: string }) => void): () => void

  onStreamEnd(callback: (data: { streamId: string }) => void): () => void

  onStreamError(callback: (data: { streamId: string; error: string }) => void): () => void

  apiUpload(args: {
    path: string
    fileName: string
    fileBuffer: ArrayBuffer
    fileType: string
    fields?: Record<string, string>
  }): Promise<{ status: number; ok: boolean; body: string }>

  getConfig(): Promise<{ backendUrl: string; accessToken: string }>
}
