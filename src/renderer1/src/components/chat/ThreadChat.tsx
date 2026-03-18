/**
 * ThreadChat.tsx — Main conversation view
 *
 * Uses assistant-ui ThreadPrimitive for scroll management,
 * message rendering, and sticky composer footer.
 */

import type { FC } from 'react'
import { AuiIf, ThreadPrimitive } from '@assistant-ui/react'
import { ArrowDownIcon } from 'lucide-react'
import { TooltipIconButton } from '@renderer/components/assistant-ui/tooltip-icon-button'
import { UserMessage, EditComposer, AssistantMessage } from './ChatMessages'
import { ChatComposer } from './ChatComposer'

const ThreadWelcome: FC = () => (
  <div className="mx-auto flex w-full max-w-[44rem] grow flex-col items-center justify-center px-4 py-16">
    <h1 className="mb-2 text-2xl font-semibold animate-in fade-in slide-in-from-bottom-2 duration-300">
      Hello there!
    </h1>
    <p className="text-muted-foreground text-xl animate-in fade-in slide-in-from-bottom-2 delay-75 duration-300">
      How can I help you today?
    </p>
  </div>
)

const ScrollToBottom: FC = () => (
  <ThreadPrimitive.ScrollToBottom asChild>
    <TooltipIconButton
      tooltip="Scroll to bottom"
      variant="outline"
      className="absolute -top-12 z-10 self-center rounded-full p-4 disabled:invisible bg-background hover:bg-accent"
    >
      <ArrowDownIcon />
    </TooltipIconButton>
  </ThreadPrimitive.ScrollToBottom>
)

export function ThreadChat(): React.JSX.Element {
  return (
    <ThreadPrimitive.Root
      className="aui-root flex h-full flex-col bg-background @container"
      style={{ ['--thread-max-width' as string]: '44rem' }}
    >
      <ThreadPrimitive.Viewport
        turnAnchor="top"
        className="relative flex flex-1 flex-col overflow-x-hidden overflow-y-scroll scroll-smooth px-4 pt-4"
      >
        <AuiIf condition={(s) => s.thread.isEmpty}>
          <ThreadWelcome />
        </AuiIf>

        <ThreadPrimitive.Messages components={{ UserMessage, EditComposer, AssistantMessage }} />

        <ThreadPrimitive.ViewportFooter className="sticky bottom-0 mx-auto mt-auto flex w-full max-w-(--thread-max-width) flex-col gap-2 overflow-visible rounded-t-3xl bg-background pb-4 md:pb-6">
          <ScrollToBottom />
          <ChatComposer />
        </ThreadPrimitive.ViewportFooter>
      </ThreadPrimitive.Viewport>
    </ThreadPrimitive.Root>
  )
}
