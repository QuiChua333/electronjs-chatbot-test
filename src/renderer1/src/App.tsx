import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { MessageSquareIcon, HomeIcon } from 'lucide-react'
import Versions from './components/Versions'
import electronLogo from './assets/electron.svg'
import { useAppStore } from './store/useAppStore'
import ChatPage from './pages/ChatPage'
import { cn } from './lib/utils'

type Page = 'home' | 'chat'

async function fetchRuntimeTime(): Promise<string> {
  await new Promise((resolve) => setTimeout(resolve, 200))
  return new Date().toLocaleTimeString()
}

function App(): React.JSX.Element {
  const [page, setPage] = useState<Page>('chat')
  const { theme } = useAppStore()

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  return (
    <>
      {/* ── Nav Bar ─────────────────────────────────────────────────── */}
      <nav className="flex shrink-0 items-center gap-1 border-b border-border/60 bg-background px-3 py-1.5">
        {[
          { id: 'home' as const, label: 'Home', icon: HomeIcon },
          { id: 'chat' as const, label: 'Chat', icon: MessageSquareIcon }
        ].map((tab) => {
          const Icon = tab.icon
          const active = page === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => setPage(tab.id)}
              className={cn(
                'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-all',
                active
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground hover:bg-accent'
              )}
            >
              <Icon className="size-4" />
              {tab.label}
            </button>
          )
        })}
      </nav>

      {/* ── Page Content ────────────────────────────────────────────── */}
      {page === 'home' && <HomePage />}
      {page === 'chat' && <ChatPage />}
    </>
  )
}

function HomePage(): React.JSX.Element {
  const ipcHandle = async (): Promise<void> => {
    const result = await window.api.app.ping()
    if (!result.success) {
      console.error('Ping failed:', result.error)
      return
    }
    console.log(result.data)
  }

  const handleLaunchPostman = async (): Promise<void> => {
    const result = await window.api.app.launchPostman()
    if (!result.success) {
      console.error('Launch Postman failed:', result.error)
    }
  }

  const handleExportExcel = async (): Promise<void> => {
    const sampleRows = [
      { Name: 'Alice', Age: 30, Department: 'Engineering' },
      { Name: 'Bob', Age: 25, Department: 'Design' },
      { Name: 'Charlie', Age: 35, Department: 'Marketing' }
    ]
    const result = await window.api.app.exportExcel(sampleRows)
    if (!result.success) {
      console.error('Export Excel failed:', result.error)
    }
  }

  const { count, increase, decrease, theme, compact, toggleTheme, toggleCompact } = useAppStore()
  const { data, isFetching, refetch } = useQuery({
    queryKey: ['runtime-time'],
    queryFn: fetchRuntimeTime
  })

  return (
    <div
      className={compact ? 'home-page' : 'home-page'}
      style={compact ? { transform: 'scale(0.94)' } : undefined}
    >
      <img alt="logo" className="logo" src={electronLogo} />
      <div className="creator">Powered by electron-vite</div>
      <div className="text">
        Build an Electron app with <span className="react">React</span>
        &nbsp;and <span className="ts">TypeScript</span>
      </div>
      <p className="tip">
        Please try pressing <code>F12</code> to open the devTool
      </p>
      <div className="actions">
        <div className="action">
          <a href="https://electron-vite.org/" target="_blank" rel="noreferrer">
            Documentation
          </a>
        </div>
        <div className="action">
          <a target="_blank" rel="noreferrer" onClick={ipcHandle}>
            Send IPC
          </a>
        </div>
      </div>
      <section className="mt-4 w-full max-w-md rounded-xl border border-orange-400/30 bg-orange-500/10 p-4 text-left text-sm text-white backdrop-blur">
        <h2 className="mb-3 text-base font-semibold text-orange-300">Launch Apps</h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleLaunchPostman}
            className="flex items-center gap-2 rounded-md bg-orange-500 px-4 py-2 font-medium text-white hover:bg-orange-600 active:scale-95"
          >
            Open Postman
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="flex items-center gap-2 rounded-md bg-green-600 px-4 py-2 font-medium text-white hover:bg-green-700 active:scale-95"
          >
            Export Excel
          </button>
        </div>
      </section>
      <section className="mt-6 w-full max-w-md rounded-xl border border-white/20 bg-black/40 p-4 text-left text-sm text-white backdrop-blur">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">Tailwind + Zustand + React Query</h2>
          <span className="rounded bg-cyan-300/20 px-2 py-1 text-xs text-cyan-200">ready</span>
        </div>
        <div className="mb-3 flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="rounded-md border border-white/30 px-3 py-1 hover:bg-white/10"
          >
            Theme: {theme}
          </button>
          <button
            type="button"
            onClick={toggleCompact}
            className="rounded-md border border-white/30 px-3 py-1 hover:bg-white/10"
          >
            Compact: {compact ? 'on' : 'off'}
          </button>
        </div>
        <div className="mb-3 flex items-center gap-2">
          <button
            type="button"
            onClick={decrease}
            className="rounded-md border border-white/30 px-3 py-1 hover:bg-white/10"
          >
            -
          </button>
          <span className="min-w-12 text-center font-bold">{count}</span>
          <button
            type="button"
            onClick={increase}
            className="rounded-md border border-white/30 px-3 py-1 hover:bg-white/10"
          >
            +
          </button>
          <span className="text-xs text-white/70">Zustand counter</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-white/70">
            Query time: {isFetching ? 'loading...' : data}
          </span>
          <button
            type="button"
            onClick={() => refetch()}
            className="rounded-md border border-cyan-200/40 px-3 py-1 text-cyan-100 hover:bg-cyan-300/20"
          >
            Refetch
          </button>
        </div>
      </section>
      <Versions />
    </div>
  )
}

export default App
