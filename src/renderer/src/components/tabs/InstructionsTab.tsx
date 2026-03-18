"use client";

/**
 * InstructionsTab — Persona prompt editor with premium design.
 */

import { useState, useEffect, useCallback } from "react";
import {
  SaveIcon,
  Loader2Icon,
  RotateCcwIcon,
  TypeIcon,
  InfoIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { chatApi } from "@/lib/api/chat-api";
import { cn } from "@/lib/utils";

interface InstructionsTabProps {
  conversationId: string;
}

export function InstructionsTab({ conversationId }: InstructionsTabProps) {
  const [prompt, setPrompt] = useState("");
  const [original, setOriginal] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    if (!conversationId) return;
    try {
      const res = await fetch(
        `${(process.env.NEXT_PUBLIC_BACKEND_URL ?? "").replace(/\/$/, "")}/ai/conversations/${conversationId}`,
        {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${(await import("@/lib/constant")).ACCESS_TOKEN}`,
          },
        },
      );
      if (!res.ok) throw new Error("Failed to fetch conversation");
      const json = await res.json();
      const persona = json.data?.personaPrompt ?? "";
      setPrompt(persona);
      setOriginal(persona);
    } catch (err) {
      console.error("Failed to load instructions:", err);
    } finally {
      setLoading(false);
    }
  }, [conversationId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    try {
      await chatApi.updateThread(conversationId, { personaPrompt: prompt });
      setOriginal(prompt);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      console.error("Failed to save instructions:", err);
    } finally {
      setSaving(false);
    }
  };

  const isDirty = prompt !== original;

  if (loading) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2Icon className="size-8 animate-spin text-primary/60" />
          <p className="text-sm text-muted-foreground">Loading instructions…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/[0.03] via-background to-background custom-scrollbar">
      <div className="mx-auto flex w-full max-w-3xl flex-col space-y-8 px-6 py-10 md:px-8">
        {/* ── Header ──────────────────────────────────────────── */}
        <div>
          <h2 className="text-xl font-bold tracking-tight">Instructions</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Set a custom persona for this conversation
          </p>
        </div>

        {/* ── Info Banner ─────────────────────────────────────── */}
        <div className="flex items-start gap-3.5 rounded-2xl border border-blue-500/20 bg-blue-500/5 p-5 shadow-sm backdrop-blur-sm">
          <InfoIcon className="mt-0.5 size-5 shrink-0 text-blue-500" />
          <p className="text-[13px] leading-relaxed text-blue-700 dark:text-blue-400">
            The system instruction (persona prompt) shapes how the AI responds in this conversation.
            It is sent as a system message before every request.
          </p>
        </div>

        {/* ── Editor ──────────────────────────────────────────── */}
        <div className="space-y-4">
          <div className="relative group">
            <div className="absolute left-4 top-4 z-10">
              <TypeIcon className="size-5 text-muted-foreground/30 transition-colors group-focus-within:text-primary/60" />
            </div>
            <div className={cn(
              "rounded-2xl border border-border/40 bg-card/80 p-1.5 shadow-sm backdrop-blur-sm ring-1 ring-inset transition-all duration-300",
              isDirty ? "ring-amber-400/30 border-amber-400/20" : "ring-border/20 focus-within:ring-primary/20",
            )}>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="e.g. You are a strict product analyst. Always respond with structured bullet points. Focus on actionable insights…"
                className={cn(
                  "min-h-[240px] w-full resize-y rounded-xl bg-background/50 p-4 pl-12 text-[14px] leading-relaxed outline-none transition-all duration-200",
                  "placeholder:text-muted-foreground/40",
                  "focus:bg-card focus:shadow-sm"
                )}
                rows={8}
              />
            </div>
          </div>

          {/* Status bar */}
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">
              {prompt.length} character{prompt.length !== 1 ? "s" : ""}
              {isDirty && (
                <span className="ml-2 text-amber-500">• Unsaved changes</span>
              )}
            </span>
            {saved && (
              <span className="flex items-center gap-1 text-xs font-medium text-emerald-500 animate-in fade-in duration-300">
                <span className="size-1.5 rounded-full bg-emerald-500" />
                Saved successfully
              </span>
            )}
          </div>
        </div>

        {/* ── Actions ─────────────────────────────────────────── */}
        <div className="flex gap-3">
          <Button
            onClick={handleSave}
            disabled={!isDirty || saving}
            className="gap-2 rounded-full bg-gradient-to-r from-primary to-primary/80 px-6 font-semibold shadow-lg shadow-primary/25 transition-all hover:scale-105 hover:shadow-primary/40 disabled:opacity-50 disabled:hover:scale-100"
          >
            {saving ? (
              <Loader2Icon className="size-4 animate-spin" />
            ) : (
              <SaveIcon className="size-4" />
            )}
            Save Changes
          </Button>
          {isDirty && (
            <Button
              variant="ghost"
              onClick={() => setPrompt(original)}
              className="gap-1.5 rounded-full text-muted-foreground"
            >
              <RotateCcwIcon className="size-4" />
              Revert
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
