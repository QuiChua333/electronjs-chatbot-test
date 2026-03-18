"use client";

/**
 * hitl-card.tsx — Human-in-the-Loop approval card
 *
 * Displays pending tool calls that require user approval before the agent
 * can continue.  Each action request shows its tool name and arguments.
 * The user can approve or reject **all** pending actions at once.
 *
 * Flow:
 *   Backend sends interrupt via stream
 *     → store saves `pendingInterruptByThread[threadId]`
 *     → HitlCard mounts inside ThreadChat
 *   User clicks Approve / Reject
 *     → store.resolveInterrupt(threadId, "accept" | "reject")
 *     → POST /ai/resume-interrupt with one decision per action_request
 *     → on accept the store streams the agent continuation
 */

import { useState } from "react";
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  ShieldAlertIcon,
  XIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useChatStore } from "@/lib/store/chat-store";
import type { HitlActionRequest, HitlInterrupt } from "@/lib/types/chat";
import { cn } from "@/lib/utils";

// ─── Sub-component: one action request row ─────────────────────────────────────

function ActionRequestRow({ request }: { request: HitlActionRequest }) {
  const [expanded, setExpanded] = useState(false);
  const hasArgs = request.args && Object.keys(request.args).length > 0;

  const label = request.action
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <div className="rounded-lg border border-border/50 bg-background/60 px-3 py-2">
      {/* Tool name */}
      <div className="flex items-center gap-2">
        <span className="size-1.5 shrink-0 rounded-full bg-amber-500" />
        <p className="text-sm font-medium text-foreground">{label}</p>
      </div>

      {/* Optional description */}
      {request.description && (
        <p className="mt-0.5 pl-[14px] text-xs leading-relaxed text-muted-foreground">
          {request.description}
        </p>
      )}

      {/* Expandable arguments */}
      {hasArgs && (
        <div className="mt-1.5 pl-[14px]">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            {expanded ? (
              <ChevronUpIcon className="size-3" />
            ) : (
              <ChevronDownIcon className="size-3" />
            )}
            {expanded ? "Ẩn tham số" : "Xem tham số"}
          </button>
          {expanded && (
            <pre className="mt-1.5 max-h-48 overflow-auto rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground whitespace-pre-wrap break-all">
              {JSON.stringify(request.args, null, 2)}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main card ─────────────────────────────────────────────────────────────────

interface HitlCardProps {
  interrupt: HitlInterrupt;
  threadId: string;
}

export function HitlCard({ interrupt, threadId }: HitlCardProps) {
  const [status, setStatus] = useState<"idle" | "resolving" | "done">("idle");
  const resolveInterrupt = useChatStore((s) => s.resolveInterrupt);

  const handle = async (type: "accept" | "reject") => {
    if (status !== "idle") return;
    setStatus("resolving");
    try {
      await resolveInterrupt(threadId, type);
    } finally {
      setStatus("done");
    }
  };

  return (
    <div
      className={cn(
        "rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-3 dark:border-amber-800/50 dark:bg-amber-950/20",
        status === "done" && "pointer-events-none opacity-50",
      )}
    >
      {/* Header */}
      <div className="flex items-center gap-2">
        <ShieldAlertIcon className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <p className="text-sm font-medium text-foreground">
          Yêu cầu phê duyệt
        </p>
      </div>

      {/* Action request list */}
      <div className="mt-2.5 space-y-2 pl-1.5">
        {interrupt.actionRequests.map((req) => (
          <ActionRequestRow key={req.toolCallId} request={req} />
        ))}
      </div>

      {/* Approve / Reject buttons */}
      {status !== "done" && (
        <div className="mt-3 flex items-center gap-2 pl-1.5">
          <Button
            size="sm"
            variant="default"
            disabled={status === "resolving"}
            onClick={() => handle("accept")}
            className="h-7 gap-1.5 px-3 text-xs"
          >
            {status === "resolving" ? (
              <span className="size-3 animate-spin rounded-full border border-current border-t-transparent" />
            ) : (
              <CheckIcon className="size-3" />
            )}
            Chấp nhận
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={status === "resolving"}
            onClick={() => handle("reject")}
            className="h-7 gap-1.5 px-3 text-xs"
          >
            <XIcon className="size-3" />
            Từ chối
          </Button>
        </div>
      )}
    </div>
  );
}
