"use client";

/**
 * messages.tsx
 *
 * UserMessage and AssistantMessage renderers.
 * Mirrors chat-langchain's messages structure but uses
 * assistant-ui MessagePrimitive + MarkdownText for rich output.
 */

import type { FC } from "react";
import {
  ActionBarPrimitive,
  AuiIf,
  BranchPickerPrimitive,
  ComposerPrimitive,
  MessagePrimitive,
  type ToolCallMessagePartComponent,
  useAuiState,
} from "@assistant-ui/react";
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  ExternalLinkIcon,
  FileCode2Icon,
  Loader2Icon,
  PencilIcon,
  RefreshCwIcon,
  TerminalIcon,
} from "lucide-react";
import {
  MarkdownText,
  MarkdownTextNoCode,
} from "@/components/assistant-ui/markdown-text";
import {
  Reasoning,
  ReasoningGroup,
  ThinkingBox,
} from "@/components/assistant-ui/reasoning";
import { TooltipIconButton } from "@/components/assistant-ui/tooltip-icon-button";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useChatStore } from "@/lib/store/chat-store";
import { useShallow } from "zustand/shallow";
import { HitlCard } from "./hitl-card";

// ─── Tool names treated as canvas artifacts ────────────────────────────────────

const ARTIFACT_TOOL_NAMES = new Set([
  "render_html",
  "create_artifact",
  "render_artifact",
  "generate_html",
  "write_code",
]);

// ─── Tool UI: Gemini-style artifact card ──────────────────────────────────────

/**
 * Clickable card shown inside the assistant message for canvas artifacts.
 * Clicking it opens the canvas panel (like Gemini's artifact card).
 */
const ArtifactCard: ToolCallMessagePartComponent = ({
  toolCallId,
  toolName,
  args,
  status,
}) => {
  const { currentThreadId, openCanvas } = useChatStore(
    useShallow((s) => ({
      currentThreadId: s.currentThreadId,
      openCanvas: s.openCanvas,
    })),
  );
  const a = (args ?? {}) as Record<string, unknown>;
  const title = (a.title as string | undefined) ?? toolName;

  return (
    <button
      onClick={() => openCanvas(currentThreadId, toolCallId ?? toolName)}
      className="my-2 flex w-full max-w-xs cursor-pointer items-center gap-3 rounded-xl border bg-muted/50 px-4 py-3 text-left transition-colors hover:bg-muted"
    >
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-background">
        <FileCode2Icon className="size-4 text-muted-foreground" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium text-sm">{title}</div>
        <div className="mt-0.5 flex items-center gap-1 text-muted-foreground text-xs">
          {status.type === "running" ? (
            <>
              <Loader2Icon className="size-3 animate-spin" />
              <span>Đang tạo…</span>
            </>
          ) : (
            <>
              <ExternalLinkIcon className="size-3" />
              <span>Nhấn để xem</span>
            </>
          )}
        </div>
      </div>
    </button>
  );
};

/**
 * Fallback for any unrecognised tool call — rendered as a collapsed code badge.
 */
const GenericToolBadge: ToolCallMessagePartComponent = ({
  toolName,
  status,
}) => (
  <div className="my-1 inline-flex items-center gap-1.5 rounded border bg-muted px-2.5 py-1 font-mono text-muted-foreground text-xs">
    <TerminalIcon className="size-3" />
    {toolName}()
    {status.type === "running" && (
      <Loader2Icon className="size-3 animate-spin" />
    )}
  </div>
);

// ─── Smart text renderer ──────────────────────────────────────────────────────

/**
 * Text renderer for assistant messages.
 * Hides fenced code blocks when the message has a canvas artifact
 * (the code is shown in the canvas panel instead of inline).
 */
const AssistantMessageText: FC = () => {
  const hasArtifact = useAuiState((s) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const content = (s as any).message?.content;
    if (!Array.isArray(content)) return false;
    return (content as Array<{ type?: string; toolName?: string }>).some(
      (p) =>
        p.type === "tool-call" && ARTIFACT_TOOL_NAMES.has(p.toolName ?? ""),
    );
  });
  return hasArtifact ? <MarkdownTextNoCode /> : <MarkdownText />;
};

// ─── Branch Picker ─────────────────────────────────────────────────────────────

const BranchPicker: FC<{ className?: string }> = ({ className }) => (
  <BranchPickerPrimitive.Root
    hideWhenSingleBranch
    className={cn(
      "mr-2 -ml-2 inline-flex items-center text-muted-foreground text-xs",
      className,
    )}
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
);

// ─── User Message ──────────────────────────────────────────────────────────────

export const UserMessage: FC = () => (
  <MessagePrimitive.Root
    className="mx-auto grid w-full max-w-[44rem] auto-rows-auto grid-cols-[minmax(72px,1fr)_auto] content-start gap-y-2 px-2 py-3 [&:where(>*)]:col-start-2"
    data-role="user"
  >
    <div className="relative col-start-2 min-w-0">
      {/* Bubble */}
      <div className="wrap-break-word rounded-2xl bg-muted px-4 py-2.5 text-foreground">
        <MessagePrimitive.Parts />
      </div>

      {/* Edit button — floating left of bubble */}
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

    {/* Branch picker below bubble */}
    <BranchPicker className="col-span-full col-start-1 row-start-3 -mr-1 justify-end" />
  </MessagePrimitive.Root>
);

// ─── Edit Composer (inline edit mode for user messages) ────────────────────────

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
);

// ─── Assistant Message ─────────────────────────────────────────────────────────

export const AssistantMessage: FC = () => {
  const isLast = useAuiState((s) => s.message?.isLast);
  const status = useAuiState((s) => s.message?.status?.type);
  const content = useAuiState((s) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (s as any).message?.content;
  });

  const { currentThreadId, pendingInterrupt } = useChatStore(
    useShallow((s) => ({
      currentThreadId: s.currentThreadId,
      pendingInterrupt: s.pendingInterruptByThread[s.currentThreadId],
    })),
  );

  const hasContent =
    Array.isArray(content) &&
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    content.some((p: any) => {
      if (p.type === "text" && p.text?.trim()) return true;
      if (p.type === "reasoning" && p.text?.trim()) return true;
      if (p.type === "tool-call") return true;
      return false;
    });

  const isHitlVisible = isLast && pendingInterrupt;

  if (!hasContent && !isHitlVisible && status !== "running") {
    return null;
  }

  return (
    <MessagePrimitive.Root
      className="mx-auto w-full max-w-[44rem] px-2 py-3"
      data-role="assistant"
    >
      {/* Content */}
      <div className="wrap-break-word text-foreground leading-relaxed">
        <ThinkingBox />
        <MessagePrimitive.Parts
          components={{
            Text: AssistantMessageText,
            Reasoning,
            ReasoningGroup,
            tools: {
              // Known artifact tools get the Gemini-style card
              by_name: {
                render_html: ArtifactCard,
                create_artifact: ArtifactCard,
                render_artifact: ArtifactCard,
                generate_html: ArtifactCard,
                write_code: ArtifactCard,
              },
              // Unknown tools fall back to the generic badge
              Fallback: GenericToolBadge,
            },
          }}
        />

        {/* HITL card — embedded within the assistant message bubble */}
        {isLast && pendingInterrupt && (
          <div className="mt-4 w-full">
            <HitlCard interrupt={pendingInterrupt} threadId={currentThreadId} />
          </div>
        )}
      </div>

      {/* Action bar */}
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
  );
};
