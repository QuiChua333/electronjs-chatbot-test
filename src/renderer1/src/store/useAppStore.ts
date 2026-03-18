import { create } from 'zustand'
import { persist } from 'zustand/middleware'

type Theme = 'dark' | 'light'

type AppState = {
  count: number
  theme: Theme
  compact: boolean
  increase: () => void
  decrease: () => void
  toggleTheme: () => void
  toggleCompact: () => void
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      count: 0,
      theme: 'dark',
      compact: false,
      increase: () => set((state) => ({ count: state.count + 1 })),
      decrease: () => set((state) => ({ count: state.count - 1 })),
      toggleTheme: () => set((state) => ({ theme: state.theme === 'dark' ? 'light' : 'dark' })),
      toggleCompact: () => set((state) => ({ compact: !state.compact }))
    }),
    {
      name: 'app-store'
    }
  )
)
