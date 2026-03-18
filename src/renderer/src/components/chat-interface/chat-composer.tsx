"use client";

/**
 * chat-composer.tsx
 *
 * The message input bar at the bottom of the chat.
 * Mirrors chat-langchain's ChatComposer — Send vs Cancel state.
 *
 * Uses assistant-ui ComposerPrimitive + AuiIf
 * so it integrates seamlessly with ExternalStoreRuntime.
 */

import { AuiIf, ComposerPrimitive } from "@assistant-ui/react";
import { ArrowUpIcon, BugIcon, PaletteIcon, SquareIcon } from "lucide-react";
import { useShallow } from "zustand/shallow";
import { useChatStore } from "@/lib/store/chat-store";
import {
  ComposerAddAttachment,
  ComposerAttachments,
} from "@/components/assistant-ui/attachment";
import { TooltipIconButton } from "@/components/assistant-ui/tooltip-icon-button";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// ── Action area (Send / Cancel toggle) ───────────────────────────────────────

function ComposerAction() {
  const { currentThreadId, triggerFakeInterrupt, triggerFakeArtifact } =
    useChatStore(
      useShallow((s) => ({
        currentThreadId: s.currentThreadId,
        triggerFakeInterrupt: s.__dev_triggerFakeInterrupt,
        triggerFakeArtifact: s.__dev_triggerFakeArtifact,
      })),
    );

  return (
    <div className="relative mx-2 mb-2 flex items-center justify-between">
      <div className="flex items-center gap-1">
        <ComposerAddAttachment />
        {/* ── DEV: inject fake HITL interrupt ──────────────────────────────── */}
        {process.env.NODE_ENV === "development" && (
          <TooltipIconButton
            tooltip="[DEV] Trigger fake HITL interrupt"
            side="top"
            variant="ghost"
            size="icon"
            className="size-7 rounded-full text-muted-foreground/40 hover:text-amber-500"
            onClick={() => triggerFakeInterrupt(currentThreadId)}
          >
            <BugIcon className="size-3.5" />
          </TooltipIconButton>
        )}{" "}
        {/* ── DEV: inject fake canvas artifact ─────────────────────────────── */}
        {process.env.NODE_ENV === "development" && (
          <TooltipIconButton
            tooltip="[DEV] Trigger fake canvas artifact"
            side="top"
            variant="ghost"
            size="icon"
            className="size-7 rounded-full text-muted-foreground/40 hover:text-violet-500"
            onClick={() => triggerFakeArtifact(currentThreadId)}
          >
            <PaletteIcon className="size-3.5" />
          </TooltipIconButton>
        )}{" "}
      </div>

      {/* Show Send when not running */}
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

      {/* Show Cancel while running */}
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
  );
}

// ── Main Composer ─────────────────────────────────────────────────────────────

interface ChatComposerProps {
  /** Extra class names for the outer wrapper */
  className?: string;
}

export function ChatComposer({ className }: ChatComposerProps) {
  return (
    <ComposerPrimitive.Root
      className={cn("relative flex w-full flex-col", className)}
    >
      <ComposerPrimitive.AttachmentDropzone
        className={cn(
          "flex w-full flex-col rounded-2xl border border-input bg-background px-1 pt-2",
          "outline-none transition-shadow",
          "has-[textarea:focus-visible]:border-ring has-[textarea:focus-visible]:ring-2 has-[textarea:focus-visible]:ring-ring/20",
          "data-[dragging=true]:border-ring data-[dragging=true]:border-dashed data-[dragging=true]:bg-accent/50",
        )}
      >
        {/* Attachment previews */}
        <ComposerAttachments />

        {/* Text input */}
        <ComposerPrimitive.Input
          placeholder="Send a message…"
          className="mb-1 max-h-32 min-h-14 w-full resize-none bg-transparent px-4 pb-3 pt-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-0"
          rows={1}
          autoFocus
          aria-label="Message input"
        />

        {/* Send / Cancel toggle */}
        <ComposerAction />
      </ComposerPrimitive.AttachmentDropzone>
    </ComposerPrimitive.Root>
  );
}
