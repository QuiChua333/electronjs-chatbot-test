/**
 * ChatMessages.tsx — User and Assistant message renderers
 */

import type { FC } from 'react'
import {
  ActionBarPrimitive,
  AuiIf,
  BranchPickerPrimitive,
  ComposerPrimitive,
  MessagePrimitive
} from '@assistant-ui/react'
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  PencilIcon,
  RefreshCwIcon
} from 'lucide-react'
import { MarkdownText } from '@renderer/components/assistant-ui/markdown-text'
import { TooltipIconButton } from '@renderer/components/assistant-ui/tooltip-icon-button'
import { Button } from '@renderer/components/ui/button'
import { cn } from '@renderer/lib/utils'
import { useShallow } from 'zustand/shallow'
import { useChatStore } from '@renderer/store/chat-store'
import { HitlCard } from './HitlCard'
import { Reasoning, ReasoningGroup, ThinkingBox } from '@renderer/components/assistant-ui/reasoning'

// ── Branch Picker ────────────────────────────────────────────────────────────────

const BranchPicker: FC<{ className?: string }> = ({ className }) => (
  <BranchPickerPrimitive.Root
    hideWhenSingleBranch
    className={cn('mr-2 -ml-2 inline-flex items-center text-muted-foreground text-xs', className)}
  >
    <BranchPickerPrimitive.Previous asChild>
      <TooltipIconButton tooltip="Previous">
        <ChevronLeftIcon className="size-3" />
      </TooltipIconButton>
    </BranchPickerPrimitive.Previous>
    <span className="font-medium">
      <BranchPickerPrimitive.Number /> / <BranchPickerPrimitive.Count />
    </span>
    <BranchPickerPrimitive.Next asChild>
      <TooltipIconButton tooltip="Next">
        <ChevronRightIcon className="size-3" />
      </TooltipIconButton>
    </BranchPickerPrimitive.Next>
  </BranchPickerPrimitive.Root>
)

// ── User Message ─────────────────────────────────────────────────────────────────

export const UserMessage: FC = () => (
  <MessagePrimitive.Root
    className="mx-auto grid w-full max-w-[44rem] auto-rows-auto grid-cols-[minmax(72px,1fr)_auto] content-start gap-y-2 px-2 py-3 [&:where(>*)]:col-start-2"
    data-role="user"
  >
    <div className="relative col-start-2 min-w-0">
      <div className="wrap-break-word rounded-2xl bg-muted px-4 py-2.5 text-foreground">
        <MessagePrimitive.Parts />
      </div>
      <div className="absolute top-1/2 left-0 -translate-x-full -translate-y-1/2 pr-2">
        <ActionBarPrimitive.Root
          hideWhenRunning
          autohide="not-last"
          className="flex flex-col items-end"
        >
          <ActionBarPrimitive.Edit asChild>
            <TooltipIconButton tooltip="Edit" className="p-4">
              <PencilIcon />
            </TooltipIconButton>
          </ActionBarPrimitive.Edit>
        </ActionBarPrimitive.Root>
      </div>
    </div>
    <BranchPicker className="col-span-full col-start-1 row-start-3 -mr-1 justify-end" />
  </MessagePrimitive.Root>
)

// ── Edit Composer ────────────────────────────────────────────────────────────────

export const EditComposer: FC = () => (
  <MessagePrimitive.Root className="mx-auto flex w-full max-w-[44rem] flex-col px-2 py-3">
    <ComposerPrimitive.Root className="ml-auto flex w-full max-w-[85%] flex-col rounded-2xl bg-muted">
      <ComposerPrimitive.Input
        className="min-h-14 w-full resize-none bg-transparent p-4 text-foreground text-sm outline-none"
        autoFocus
      />
      <div className="mx-3 mb-3 flex items-center gap-2 self-end">
        <ComposerPrimitive.Cancel asChild>
          <Button variant="ghost" size="sm">
            Cancel
          </Button>
        </ComposerPrimitive.Cancel>
        <ComposerPrimitive.Send asChild>
          <Button size="sm">Update</Button>
        </ComposerPrimitive.Send>
      </div>
    </ComposerPrimitive.Root>
  </MessagePrimitive.Root>
)

// ── Assistant Message ────────────────────────────────────────────────────────────

export const AssistantMessage: FC = () => {
  const { currentThreadId, pendingInterrupt } = useChatStore(
    useShallow((s) => ({
      currentThreadId: s.currentThreadId,
      pendingInterrupt: s.pendingInterruptByThread[s.currentThreadId]
    }))
  )

  return (
    <MessagePrimitive.Root className="mx-auto w-full max-w-[44rem] px-2 py-3" data-role="assistant">
      <div className="wrap-break-word text-foreground leading-relaxed">
        <ThinkingBox />
        <MessagePrimitive.Parts
          components={{
            Text: MarkdownText,
            Reasoning,
            ReasoningGroup
          }}
        />
      </div>

      <MessagePrimitive.If last>
        {pendingInterrupt && (
          <div className="mt-4 w-full">
            <HitlCard interrupt={pendingInterrupt} threadId={currentThreadId} />
          </div>
        )}
      </MessagePrimitive.If>

      <div className="mt-1 ml-2 flex">
        <BranchPicker />
        <ActionBarPrimitive.Root
          hideWhenRunning
          autohide="not-last"
          autohideFloat="single-branch"
          className="col-start-3 row-start-2 -ml-1 flex gap-1 text-muted-foreground data-floating:absolute data-floating:rounded-md data-floating:border data-floating:bg-background data-floating:p-1 data-floating:shadow-sm"
        >
          <ActionBarPrimitive.Copy asChild>
            <TooltipIconButton tooltip="Copy">
              <AuiIf condition={(s) => s.message.isCopied}>
                <CheckIcon />
              </AuiIf>
              <AuiIf condition={(s) => !s.message.isCopied}>
                <CopyIcon />
              </AuiIf>
            </TooltipIconButton>
          </ActionBarPrimitive.Copy>
          <ActionBarPrimitive.Reload asChild>
            <TooltipIconButton tooltip="Regenerate">
              <RefreshCwIcon />
            </TooltipIconButton>
          </ActionBarPrimitive.Reload>
        </ActionBarPrimitive.Root>
      </div>
    </MessagePrimitive.Root>
  )
}
