/**
 * ThreadSidebar.tsx — Thread history sidebar
 *
 * Desktop: fixed left panel with:
 * - New chat button
 * - Thread list grouped by date (Today / Yesterday / Last 7 days / Older)
 * - Loading skeleton while threads are being fetched from backend
 */

import { useState, useRef, useMemo, type KeyboardEvent } from 'react'
import { SquarePen, Pencil, Trash2, Check, X } from 'lucide-react'
import { useChatStore } from '@renderer/store/chat-store'
import { cn } from '@renderer/lib/utils'
import { Input } from '@renderer/components/ui/input'
import { Button } from '@renderer/components/ui/button'
import { Skeleton } from '@renderer/components/ui/skeleton'

// ── Date helpers ────────────────────────────────────────────────────────────────

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

function groupLabel(dateStr: string): string {
  const d = new Date(dateStr)
  const now = new Date()
  const today = startOfDay(now)
  const day = startOfDay(d)

  if (day === today) return 'Today'
  if (day === today - 86400000) return 'Yesterday'
  if (day > today - 7 * 86400000) return 'Last 7 days'
  return 'Older'
}

// ── Thread Item ─────────────────────────────────────────────────────────────────

function ThreadItem({
  title,
  isActive,
  onSwitch,
  onDelete,
  onRename
}: {
  title: string
  isActive: boolean
  onSwitch: () => void
  onDelete: () => void
  onRename: (title: string) => void
}): React.JSX.Element {
  const [hovering, setHovering] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [renameVal, setRenameVal] = useState(title)
  const inputRef = useRef<HTMLInputElement>(null)

  const startRename = (): void => {
    setRenameVal(title)
    setRenaming(true)
    setTimeout(() => inputRef.current?.focus(), 0)
  }

  const commit = (): void => {
    const trimmed = renameVal.trim()
    if (trimmed && trimmed !== title) onRename(trimmed)
    setRenaming(false)
  }

  const handleKey = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Enter') commit()
    if (e.key === 'Escape') setRenaming(false)
  }

  return (
    <div
      className={cn(
        'group flex items-center gap-0 rounded-lg transition-colors',
        isActive ? 'bg-muted' : 'hover:bg-muted'
      )}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
    >
      {renaming ? (
        <div className="flex flex-1 items-center gap-1 px-2 py-1">
          <Input
            ref={inputRef}
            value={renameVal}
            onChange={(e) => setRenameVal(e.target.value)}
            onKeyDown={handleKey}
            onBlur={commit}
            className="h-7 flex-1 border-none bg-transparent px-1 py-0 text-sm focus-visible:ring-1 focus-visible:ring-ring"
          />
          <button
            className="shrink-0 rounded p-0.5 hover:text-green-500"
            onMouseDown={(e) => {
              e.preventDefault()
              commit()
            }}
          >
            <Check className="size-3.5" />
          </button>
          <button
            className="shrink-0 rounded p-0.5 hover:text-destructive"
            onMouseDown={(e) => {
              e.preventDefault()
              setRenaming(false)
            }}
          >
            <X className="size-3.5" />
          </button>
        </div>
      ) : (
        <>
          <Button
            variant="ghost"
            size="sm"
            className="h-9 flex-1 justify-start truncate px-3 text-left text-sm font-normal hover:bg-transparent"
            onClick={onSwitch}
            onDoubleClick={startRename}
          >
            <span className="truncate">{title}</span>
          </Button>
          <div
            className={cn(
              'flex items-center gap-0.5 pr-1 transition-opacity',
              hovering || isActive ? 'opacity-100' : 'opacity-0'
            )}
          >
            <button
              title="Rename"
              onClick={startRename}
              className="rounded p-1.5 text-muted-foreground hover:text-foreground"
            >
              <Pencil className="size-3.5" />
            </button>
            <button
              title="Delete"
              onClick={onDelete}
              className="rounded p-1.5 text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        </>
      )}
    </div>
  )
}

// ── Sidebar ─────────────────────────────────────────────────────────────────────

export function ThreadSidebar(): React.JSX.Element {
  const threads = useChatStore((s) => s.threads)
  const currentThreadId = useChatStore((s) => s.currentThreadId)
  const isLoadingThreads = useChatStore((s) => s.isLoadingThreads)
  const createThread = useChatStore((s) => s.createThread)
  const switchThread = useChatStore((s) => s.switchThread)
  const deleteThread = useChatStore((s) => s.deleteThread)
  const renameThread = useChatStore((s) => s.renameThread)

  const grouped = useMemo(() => {
    const groups: Record<string, typeof threads> = {}
    const sorted = [...threads].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )
    for (const t of sorted) {
      const label = groupLabel(t.createdAt)
      ;(groups[label] ??= []).push(t)
    }
    return groups
  }, [threads])

  const groupOrder = ['Today', 'Yesterday', 'Last 7 days', 'Older']
  const showSkeleton = isLoadingThreads && threads.length === 0

  return (
    <div className="flex h-full w-[260px] shrink-0 flex-col border-r">
      {/* Header */}
      <div className="flex items-center justify-between border-b px-4 py-3">
        <p className="text-sm font-semibold">Chat History</p>
        <button
          title="New chat"
          onClick={() => createThread()}
          className="rounded p-1 text-muted-foreground transition-colors hover:text-foreground"
        >
          <SquarePen className="size-4" />
        </button>
      </div>

      {/* Thread list */}
      <div className="flex-1 overflow-y-auto">
        {showSkeleton ? (
          <div className="flex flex-col gap-1 px-2 pt-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex h-9 items-center px-3">
                <Skeleton className="h-4 w-full" />
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-4 px-2 pt-3">
            {groupOrder.map((label) => {
              const items = grouped[label]
              if (!items?.length) return null
              return (
                <div key={label}>
                  <h3 className="mb-1 pl-3 text-xs font-medium text-muted-foreground">{label}</h3>
                  <div className="flex flex-col gap-0.5">
                    {items.map((t) => (
                      <ThreadItem
                        key={t.id}
                        title={t.title ?? 'New Chat'}
                        isActive={t.id === currentThreadId}
                        onSwitch={() => switchThread(t.id)}
                        onDelete={() => deleteThread(t.id)}
                        onRename={(title) => renameThread(t.id, title)}
                      />
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
