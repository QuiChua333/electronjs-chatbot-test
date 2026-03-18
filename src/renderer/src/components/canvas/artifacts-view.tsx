"use client";

/**
 * artifacts-view.tsx
 *
 * Canvas / artifact side-panel.
 *
 * Opens when the user clicks an ArtifactCard in a message (or auto-opens when
 * an artifact tool-call completes). Closed via the X button or by the store.
 *
 * Source tab: live-streams the generated code while the model writes it.
 * Preview tab: enabled once the tool-call result is received; renders in a
 *              sandboxed <iframe> via srcDoc.
 */

import { useState, useEffect, useCallback, useRef } from "react";
import Editor from "react-simple-code-editor";
import hljs from "highlight.js";
import "highlight.js/styles/atom-one-dark.css";
import {
  CheckIcon,
  CodeIcon,
  CopyIcon,
  ExternalLinkIcon,
  EyeIcon,
  Loader2Icon,
  FileCode2Icon,
  RotateCcwIcon,
  XIcon,
} from "lucide-react";
import { useChatStore } from "@/lib/store/chat-store";
import { useShallow } from "zustand/shallow";
import { cn } from "@/lib/utils";

// Tool names that are treated as canvas artifacts
const ARTIFACT_TOOL_NAMES = new Set([
  "render_html",
  "create_artifact",
  "render_artifact",
  "generate_html",
  "write_code",
]);

type ArtifactState = {
  toolCallId: string;
  toolName: string;
  title: string;
  code: string;
  language: string;
  isComplete: boolean;
} | null;

export function ArtifactsView() {
  const [tab, setTab] = useState<"source" | "preview">("source");

  const { currentThreadId, canvasOpen, closeCanvas } = useChatStore(
    useShallow((s) => ({
      currentThreadId: s.currentThreadId,
      canvasOpen: s.canvasOpenByThread[s.currentThreadId] ?? false,
      closeCanvas: s.closeCanvas,
    })),
  );

  // Derive artifact: prefer the one the user selected, fall back to latest
  const artifact = useChatStore(
    useShallow((s): ArtifactState => {
      const msgs = s.messagesByThread[s.currentThreadId] ?? [];
      const selectedId = s.selectedArtifactByThread?.[s.currentThreadId];

      const extractArtifact = (p: Record<string, unknown>): ArtifactState => {
        const args = (p.args ?? {}) as Record<string, unknown>;
        return {
          toolCallId: p.toolCallId as string,
          toolName: p.toolName as string,
          title: (args.title as string | undefined) ?? (p.toolName as string),
          code: (args.code as string | undefined) ?? "",
          language: (args.language as string | undefined) ?? "html",
          isComplete: p.result !== undefined,
        };
      };

      // Search all messages for selected or latest artifact
      let latestArtifact: ArtifactState = null;
      for (let i = msgs.length - 1; i >= 0; i--) {
        const parts = msgs[i].content as unknown as Array<
          Record<string, unknown>
        >;
        for (let j = parts.length - 1; j >= 0; j--) {
          const p = parts[j];
          if (
            p.type === "tool-call" &&
            ARTIFACT_TOOL_NAMES.has(p.toolName as string)
          ) {
            // If this is the selected one, return it immediately
            if (selectedId && p.toolCallId === selectedId) {
              return extractArtifact(p);
            }
            // Track the latest as fallback
            if (!latestArtifact) {
              latestArtifact = extractArtifact(p);
            }
          }
        }
      }
      return latestArtifact;
    }),
  );

  // When a new tool-call arrives, switch back to "source" tab
  const toolCallId = artifact?.toolCallId;
  useEffect(() => {
    if (toolCallId) setTab("source");
  }, [toolCallId]);

  // When the tool-call completes, switch to "preview" automatically
  useEffect(() => {
    if (artifact?.isComplete) setTab("preview");
  }, [artifact?.isComplete, toolCallId]);

  // Derive values before early return so hooks are always called in same order
  const code = artifact?.code ?? "";
  const isComplete = artifact?.isComplete ?? false;
  const title = artifact?.title ?? "";
  const language = artifact?.language ?? "html";

  // ── Editable code state ──────────────────────────────────────────────────
  // Tracks what's in the editor (may diverge from artifact code after user edits)
  const [editedCode, setEditedCode] = useState(code);
  const [isCopied, setIsCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // While streaming, keep editor in sync with incoming code
  useEffect(() => {
    if (!isComplete) setEditedCode(code);
  }, [code, isComplete]);

  // When the selected artifact changes, reset editor to that artifact's code
  useEffect(() => {
    setEditedCode(code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toolCallId]);

  const handleCopy = useCallback(() => {
    if (!editedCode) return;
    navigator.clipboard.writeText(editedCode).then(() => {
      setIsCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setIsCopied(false), 2000);
    });
  }, [editedCode]);

  const handleOpenInNewTab = useCallback(() => {
    if (!editedCode) return;
    const blob = new Blob([editedCode], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }, [editedCode]);

  const hasEdits = editedCode !== code;

  // Not open or no artifact → hidden
  if (!canvasOpen || !artifact) return null;

  return (
    <div className="flex w-[45%] min-w-[320px] max-w-[800px] shrink-0 flex-col overflow-hidden border-l">
      {/* ── Header ──────────────────────────────────────────────────── */}
      <div className="flex items-center gap-2 border-b px-4 py-2.5">
        <FileCode2Icon className="size-4 shrink-0 text-muted-foreground" />
        <span className="flex-1 truncate font-medium text-sm">{title}</span>
        {!isComplete && (
          <span className="flex items-center gap-1 text-muted-foreground text-xs">
            <span className="size-1.5 animate-pulse rounded-full bg-amber-400" />
            Đang tạo…
          </span>
        )}
        {isComplete && (
          <span className="flex items-center gap-1 text-emerald-600 text-xs">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            Xong
          </span>
        )}
        <button
          onClick={() => closeCanvas(currentThreadId)}
          className="ml-1 rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label="Đóng canvas"
        >
          <XIcon className="size-4" />
        </button>
      </div>

      {/* ── Tab bar ─────────────────────────────────────────────────── */}
      <div className="flex shrink-0 border-b">
        <button
          onClick={() => setTab("source")}
          className={cn(
            "inline-flex flex-1 items-center justify-center gap-1.5 px-4 py-2 font-medium text-sm transition-colors",
            tab === "source"
              ? "border-b-2 border-primary text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <CodeIcon className="size-3.5" />
          Mã nguồn
        </button>

        <button
          onClick={() => isComplete && setTab("preview")}
          disabled={!isComplete}
          className={cn(
            "inline-flex flex-1 items-center justify-center gap-1.5 px-4 py-2 font-medium text-sm transition-colors",
            !isComplete
              ? "cursor-not-allowed text-muted-foreground/40"
              : tab === "preview"
                ? "border-b-2 border-primary text-foreground"
                : "text-muted-foreground hover:text-foreground",
          )}
        >
          <EyeIcon className="size-3.5" />
          Xem trước
        </button>
      </div>

      {/* ── Content ─────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-hidden">
        {tab === "source" || !isComplete ? (
          /* ── Editable source editor ── */
          <div className="relative flex h-full flex-col bg-[#282c34]">
            {/* Toolbar */}
            <div className="flex shrink-0 items-center justify-end gap-1.5 border-b border-white/10 bg-[#21252b] px-3 py-1.5">
              {hasEdits && isComplete && (
                <button
                  onClick={() => setEditedCode(code)}
                  className="flex items-center gap-1.5 rounded-md border border-white/30 px-2.5 py-1.5 text-white text-xs transition-colors hover:bg-white/10"
                  style={{ background: "rgba(255,255,255,0.08)" }}
                  aria-label="Khôi phục mã gốc"
                >
                  <RotateCcwIcon className="size-3.5" />
                  Khôi phục
                </button>
              )}
              <button
                onClick={handleCopy}
                disabled={!editedCode}
                className="flex items-center gap-1.5 rounded-md border border-white/30 px-2.5 py-1.5 text-white text-xs transition-colors hover:bg-white/10 disabled:pointer-events-none disabled:opacity-30"
                style={{ background: "rgba(255,255,255,0.08)" }}
                aria-label="Sao chép mã nguồn"
              >
                {isCopied ? (
                  <>
                    <CheckIcon className="size-3.5 text-emerald-400" />
                    <span className="text-emerald-400">Đã sao chép</span>
                  </>
                ) : (
                  <>
                    <CopyIcon className="size-3.5" />
                    <span>Sao chép</span>
                  </>
                )}
              </button>
            </div>

            {/* Editor area */}
            {!editedCode && !isComplete ? (
              <div className="flex flex-1 items-center justify-center">
                <Loader2Icon className="size-6 animate-spin text-[#636d83]" />
              </div>
            ) : (
              <div className="flex-1 overflow-auto">
                <Editor
                  value={editedCode}
                  onValueChange={setEditedCode}
                  highlight={(src) => {
                    try {
                      if (language && hljs.getLanguage(language)) {
                        return hljs.highlight(src, { language }).value;
                      }
                      return hljs.highlightAuto(src).value;
                    } catch {
                      return src;
                    }
                  }}
                  readOnly={!isComplete}
                  tabSize={2}
                  insertSpaces
                  padding={16}
                  style={{
                    fontFamily:
                      '"Fira Code", "Fira Mono", "JetBrains Mono", ui-monospace, monospace',
                    fontSize: 13,
                    lineHeight: 1.625,
                    background: "#282c34",
                    color: "#abb2bf",
                    minHeight: "100%",
                  }}
                  textareaClassName="outline-none"
                />
              </div>
            )}
          </div>
        ) : (
          /* Preview — toolbar + sandboxed iframe */
          <div className="flex h-full flex-col">
            <div className="flex shrink-0 items-center justify-end border-b bg-muted/50 px-3 py-1.5">
              <button
                onClick={handleOpenInNewTab}
                className="flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-foreground text-xs transition-colors hover:bg-muted"
                aria-label="Mở trong tab mới"
              >
                <ExternalLinkIcon className="size-3.5" />
                Mở tab mới
              </button>
            </div>
            <iframe
              className="flex-1 w-full"
              title="Artifact Preview"
              srcDoc={editedCode}
              sandbox="allow-scripts allow-same-origin allow-forms"
            />
          </div>
        )}
      </div>
    </div>
  );
}
