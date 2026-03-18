"use client";

/**
 * ChatApp.tsx — Application root layout
 *
 * Layout:
 *   ┌───────────┬──────────────────────────────────────────┐
 *   │ Sidebar   │  Tab Bar (Chat | Planning | Docs | …)   │
 *   │ (history) │  ─────────────────────────────────────── │
 *   │           │  Tab Content (chat / panel)              │
 *   │           │                          + Canvas panel  │
 *   └───────────┴──────────────────────────────────────────┘
 */

import { useState } from "react";
import {
  MessageSquareIcon,
  ListChecksIcon,
  FileTextIcon,
  SettingsIcon,
  CpuIcon,
  ServerIcon,
  ZapIcon,
} from "lucide-react";
import { useShallow } from "zustand/shallow";
import { useChatStore } from "@/lib/store/chat-store";
import { cn } from "@/lib/utils";

import { ThreadHistory } from "./thread-history";
import { ThreadChat } from "./chat-interface";
import { ArtifactsView } from "./canvas/artifacts-view";
import { PlanningTab } from "./tabs/PlanningTab";
import { DocumentsTab } from "./tabs/DocumentsTab";
import { InstructionsTab } from "./tabs/InstructionsTab";
import { ModelsTab } from "./tabs/ModelsTab";
import { McpConfigTab } from "./tabs/McpConfigTab";
import { SkillsTab } from "./tabs/SkillsTab";

// ── Tab definitions ─────────────────────────────────────────────────────────

type TabId =
  | "chat"
  | "planning"
  | "documents"
  | "instructions"
  | "models"
  | "mcp"
  | "skills";

interface TabDef {
  id: TabId;
  label: string;
  icon: typeof MessageSquareIcon;
}

const TABS: TabDef[] = [
  { id: "chat", label: "Chat", icon: MessageSquareIcon },
  { id: "planning", label: "Planning", icon: ListChecksIcon },
  { id: "documents", label: "Documents", icon: FileTextIcon },
  { id: "instructions", label: "Instructions", icon: SettingsIcon },
  { id: "models", label: "Models", icon: CpuIcon },
  { id: "mcp", label: "MCP Config", icon: ServerIcon },
  { id: "skills", label: "Skills", icon: ZapIcon },
];

// ── Component ───────────────────────────────────────────────────────────────

export function ChatApp() {
  const [activeTab, setActiveTab] = useState<TabId>("chat");
  const currentThreadId = useChatStore(
    useShallow((s) => s.currentThreadId),
  );

  return (
    <div className="relative flex h-full w-full overflow-hidden">
      {/* ── Sidebar ──────────────────────────────────────────────────── */}
      <ThreadHistory />

      {/* ── Main area ────────────────────────────────────────────────── */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* ── Tab Bar ──────────────────────────────────────────────── */}
        <div className="relative flex shrink-0 items-center gap-2.5 border-b border-border/60 bg-gradient-to-r from-background via-background to-background px-4 py-3 overflow-x-auto scrollbar-none">
          {/* Subtle gradient accent line at top */}
          <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-primary/20 to-transparent" />

          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "relative flex items-center gap-2 rounded-xl px-4 py-2.5 text-[14px] font-medium transition-all duration-300 whitespace-nowrap",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-lg shadow-primary/30 scale-105"
                    : "text-muted-foreground/70 hover:text-foreground hover:bg-accent hover:scale-[1.02]",
                )}
              >
                <Icon className={cn("size-[16px]", isActive && "drop-shadow-sm")} />
                <span>{tab.label}</span>
                {/* Active indicator line (instead of dot, looks more premium) */}
                {isActive && (
                  <span className="absolute -bottom-3 left-1/2 -translate-x-1/2 h-[3px] w-6 rounded-t-full bg-primary shadow-sm shadow-primary/50" />
                )}
              </button>
            );
          })}
        </div>

        {/* ── Tab Content ──────────────────────────────────────────── */}
        <main className="flex flex-1 overflow-hidden">
          {activeTab === "chat" && (
            <>
              <div className="flex flex-1 flex-col overflow-hidden">
                <ThreadChat />
              </div>
              <ArtifactsView />
            </>
          )}
          {activeTab === "planning" && (
            <PlanningTab conversationId={currentThreadId} />
          )}
          {activeTab === "documents" && (
            <DocumentsTab conversationId={currentThreadId} />
          )}
          {activeTab === "instructions" && (
            <InstructionsTab conversationId={currentThreadId} />
          )}
          {activeTab === "models" && <ModelsTab />}
          {activeTab === "mcp" && <McpConfigTab />}
          {activeTab === "skills" && <SkillsTab />}
        </main>
      </div>
    </div>
  );
}
