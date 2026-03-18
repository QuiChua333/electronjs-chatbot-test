/**
 * ChatComposer.tsx — Message input bar
 *
 * Send / Cancel toggle + text input, using assistant-ui ComposerPrimitive.
 */

import { AuiIf, ComposerPrimitive } from '@assistant-ui/react'
import { ArrowUpIcon, SquareIcon } from 'lucide-react'
import { TooltipIconButton } from '@renderer/components/assistant-ui/tooltip-icon-button'
import { Button } from '@renderer/components/ui/button'
import { cn } from '@renderer/lib/utils'

function ComposerAction(): React.JSX.Element {
  return (
    <div className="relative mx-2 mb-2 flex items-center justify-end">
      <AuiIf condition={(s) => !s.thread.isRunning}>
        <ComposerPrimitive.Send asChild>
          <TooltipIconButton
            tooltip="Send message"
            side="bottom"
            type="submit"
            variant="default"
            size="icon"
            className="size-8 rounded-full"
          >
            <ArrowUpIcon className="size-4" />
          </TooltipIconButton>
        </ComposerPrimitive.Send>
      </AuiIf>

      <AuiIf condition={(s) => s.thread.isRunning}>
        <ComposerPrimitive.Cancel asChild>
          <Button
            type="button"
            variant="default"
            size="icon"
            className="size-8 rounded-full"
            aria-label="Stop generating"
          >
            <SquareIcon className="size-3 fill-current" />
          </Button>
        </ComposerPrimitive.Cancel>
      </AuiIf>
    </div>
  )
}

export function ChatComposer({ className }: { className?: string }): React.JSX.Element {
  return (
    <ComposerPrimitive.Root className={cn('relative flex w-full flex-col', className)}>
      <div
        className={cn(
          'flex w-full flex-col rounded-2xl border border-input bg-background px-1 pt-2',
          'outline-none transition-shadow',
          'has-[textarea:focus-visible]:border-ring has-[textarea:focus-visible]:ring-2 has-[textarea:focus-visible]:ring-ring/20'
        )}
      >
        <ComposerPrimitive.Input
          placeholder="Send a message…"
          className="mb-1 max-h-32 min-h-14 w-full resize-none bg-transparent px-4 pb-3 pt-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-0"
          rows={1}
          autoFocus
          aria-label="Message input"
        />
        <ComposerAction />
      </div>
    </ComposerPrimitive.Root>
  )
}
