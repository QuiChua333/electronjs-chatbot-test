'use client'

/**
 * index.tsx — ThreadChat
 *
 * The main conversation view.
 * Mirrors chat-langchain's ThreadChat component but uses
 * assistant-ui ThreadPrimitive + ExternalStoreRuntime.
 *
 * Assembly:
 *   ThreadPrimitive.Root
 *     ThreadPrimitive.Viewport
 *       Welcome message (when empty)
 *       ThreadPrimitive.Messages  ← UserMessage / AssistantMessage
 *       Sticky footer
 *         Scroll-to-bottom button
 *         ChatComposer
 */

import type { FC } from 'react'
import { AuiIf, ThreadPrimitive } from '@assistant-ui/react'
import { ArrowDownIcon } from 'lucide-react'
import { TooltipIconButton } from '@/components/assistant-ui/tooltip-icon-button'
import { UserMessage, EditComposer, AssistantMessage } from './messages'
import { ChatComposer } from './chat-composer'

// ── Welcome screen (shown when thread is empty) ───────────────────────────────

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

// ── Scroll-to-bottom ──────────────────────────────────────────────────────────

const ScrollToBottom: FC = () => (
  <ThreadPrimitive.ScrollToBottom asChild>
    <TooltipIconButton
      tooltip="Scroll to bottom"
      variant="outline"
      className="absolute -top-12 z-10 self-center rounded-full p-4 disabled:invisible dark:bg-background dark:hover:bg-accent"
    >
      <ArrowDownIcon />
    </TooltipIconButton>
  </ThreadPrimitive.ScrollToBottom>
)

// ── ThreadChat ────────────────────────────────────────────────────────────────

/**
 * ThreadChat — drop-in conversation pane.
 * Expects to be rendered inside an AssistantRuntimeProvider.
 */
export function ThreadChat() {
  return (
    <ThreadPrimitive.Root
      className="aui-root flex h-full flex-col bg-background @container"
      style={{ ['--thread-max-width' as string]: '44rem' }}
    >
      <ThreadPrimitive.Viewport
        turnAnchor="top"
        className="relative flex flex-1 flex-col overflow-x-hidden overflow-y-scroll scroll-smooth px-4 pt-4"
      >
        {/* Welcome screen when thread is empty */}
        <AuiIf condition={(s) => s.thread.isEmpty}>
          <ThreadWelcome />
        </AuiIf>

        {/* Message list */}
        <ThreadPrimitive.Messages
          components={{
            UserMessage,
            EditComposer,
            AssistantMessage
          }}
        />

        {/* Sticky footer — always visible */}
        <ThreadPrimitive.ViewportFooter className="sticky bottom-0 mx-auto mt-auto flex w-full max-w-(--thread-max-width) flex-col gap-2 overflow-visible rounded-t-3xl bg-background pb-4 md:pb-6">
          <ScrollToBottom />
          <ChatComposer />
        </ThreadPrimitive.ViewportFooter>
      </ThreadPrimitive.Viewport>
    </ThreadPrimitive.Root>
  )
}
