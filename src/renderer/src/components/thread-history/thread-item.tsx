'use client'

/**
 * thread-item.tsx
 *
 * Single thread row in the sidebar.
 * - Click → switch thread
 * - Hover → show action buttons
 * - Double-click label → inline rename
 * - Delete / Archive via icon buttons
 */

import { useState, useRef, type KeyboardEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Pencil, Trash2, ArchiveIcon, Check, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ThreadItemProps } from './utils'

export function ThreadItem(props: ThreadItemProps) {
  const { label, isActive, onClick, onDelete, onRename, onArchive } = props

  const [isHovering, setIsHovering] = useState(false)
  const [isRenaming, setIsRenaming] = useState(false)
  const [renameValue, setRenameValue] = useState(label)
  const inputRef = useRef<HTMLInputElement>(null)

  const startRename = () => {
    setRenameValue(label)
    setIsRenaming(true)
    // Focus after React renders the input
    setTimeout(() => inputRef.current?.focus(), 0)
  }

  const commitRename = async () => {
    const trimmed = renameValue.trim()
    if (trimmed && trimmed !== label) {
      await onRename(trimmed)
    }
    setIsRenaming(false)
  }

  const cancelRename = () => {
    setRenameValue(label)
    setIsRenaming(false)
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') commitRename()
    if (e.key === 'Escape') cancelRename()
  }

  return (
    <div
      className={cn(
        'group flex flex-row items-center gap-0 rounded-lg transition-colors',
        isActive ? 'bg-muted' : 'hover:bg-muted'
      )}
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => setIsHovering(false)}
    >
      {isRenaming ? (
        /* ── Inline rename ─────────────────────────────────────────────── */
        <div className="flex flex-1 items-center gap-1 px-2 py-1">
          <Input
            ref={inputRef}
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={commitRename}
            className="h-7 flex-1 border-none bg-transparent px-1 py-0 text-sm
                       focus-visible:ring-1 focus-visible:ring-ring"
          />
          <button
            className="shrink-0 rounded p-0.5 hover:text-green-500"
            onMouseDown={(e) => {
              e.preventDefault()
              commitRename()
            }}
          >
            <Check className="size-3.5" />
          </button>
          <button
            className="shrink-0 rounded p-0.5 hover:text-destructive"
            onMouseDown={(e) => {
              e.preventDefault()
              cancelRename()
            }}
          >
            <X className="size-3.5" />
          </button>
        </div>
      ) : (
        /* ── Normal row ────────────────────────────────────────────────── */
        <>
          <Button
            variant="ghost"
            size="sm"
            className="h-9 flex-1 justify-start truncate px-3 text-left text-sm
                       font-normal hover:bg-transparent"
            onClick={onClick}
            onDoubleClick={startRename}
          >
            <span className="truncate">{label}</span>
          </Button>

          {/* Actions — visible on hover or when active */}
          <div
            className={cn(
              'flex items-center gap-0.5 pr-1 transition-opacity',
              isHovering || isActive ? 'opacity-100' : 'opacity-0'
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
              title="Archive"
              onClick={onArchive}
              className="rounded p-1.5 text-muted-foreground hover:text-foreground"
            >
              <ArchiveIcon className="size-3.5" />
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
