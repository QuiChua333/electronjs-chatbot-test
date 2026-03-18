/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly MAIN_VITE_BACKEND_URL: string
  readonly MAIN_VITE_ACCESS_TOKEN: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
