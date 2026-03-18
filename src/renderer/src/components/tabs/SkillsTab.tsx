"use client";

/**
 * SkillsTab — Skill management with premium design.
 */

import { useState, useEffect, useCallback } from "react";
import {
  ZapIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  Loader2Icon,
  RefreshCwIcon,
  FolderIcon,
  PowerIcon,
  PowerOffIcon,
  BookOpenIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { tabsApi } from "@/lib/api/tabs-api";
import type { Skill } from "@/lib/types/tabs";
import { cn } from "@/lib/utils";

export function SkillsTab() {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [enabledCount, setEnabledCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [reloading, setReloading] = useState(false);
  const [expandedSkill, setExpandedSkill] = useState<string | null>(null);
  const [skillContent, setSkillContent] = useState<string | null>(null);
  const [loadingContent, setLoadingContent] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const data = await tabsApi.getSkills();
      setSkills(data.skills ?? []);
      setTotalCount(data.totalCount ?? 0);
      setEnabledCount(data.enabledCount ?? 0);
    } catch (err) {
      console.error("Failed to load skills:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const handleToggle = async (name: string, enabled: boolean) => {
    try { await tabsApi.toggleSkill(name, !enabled); await refresh(); }
    catch (err) { console.error("Failed to toggle:", err); }
  };

  const handleReload = async () => {
    setReloading(true);
    try {
      const data = await tabsApi.reloadSkills();
      setSkills(data.skills ?? []); setTotalCount(data.totalCount ?? 0); setEnabledCount(data.enabledCount ?? 0);
    } catch (err) { console.error("Failed to reload:", err); }
    finally { setReloading(false); }
  };

  const handleExpand = async (name: string) => {
    if (expandedSkill === name) { setExpandedSkill(null); setSkillContent(null); return; }
    setExpandedSkill(name); setLoadingContent(true);
    try { const detail = await tabsApi.getSkill(name); setSkillContent(detail.content ?? ""); }
    catch { setSkillContent("Failed to load content."); }
    finally { setLoadingContent(false); }
  };

  if (loading) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2Icon className="size-8 animate-spin text-primary/60" />
          <p className="text-sm text-muted-foreground">Loading skills…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/[0.03] via-background to-background custom-scrollbar">
      <div className="mx-auto flex w-full max-w-3xl flex-col space-y-10 px-6 py-10 md:px-8">
        {/* ── Header ──────────────────────────────────────────── */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight">Skills</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Extend AI capabilities with custom skills •{" "}
              <span className="font-medium text-foreground/70">{enabledCount}/{totalCount} enabled</span>
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={handleReload} disabled={reloading}
            className="gap-2 rounded-full border-primary/20 bg-primary/5 px-4 text-primary font-semibold hover:bg-primary/10 hover:text-primary transition-all">
            <RefreshCwIcon className={cn("size-3.5", reloading && "animate-spin")} />
            Reload Skills
          </Button>
        </div>

        {/* ── Stats ───────────────────────────────────────────── */}
        {totalCount > 0 && (
          <div className="grid grid-cols-3 gap-4">
            <div className="flex flex-col items-center justify-center rounded-2xl border border-border/40 bg-card/80 p-5 shadow-sm backdrop-blur-sm ring-1 ring-inset ring-border/10">
              <span className="text-[28px] font-black tracking-tight">{totalCount}</span>
              <span className="text-[12px] font-bold uppercase tracking-widest text-muted-foreground mt-1">Total</span>
            </div>
            <div className="flex flex-col items-center justify-center rounded-2xl border border-emerald-500/10 bg-emerald-500/[0.03] p-5 shadow-sm backdrop-blur-md ring-1 ring-inset ring-emerald-500/20">
              <span className="text-[28px] font-black tracking-tight text-emerald-500">{enabledCount}</span>
              <span className="text-[12px] font-bold uppercase tracking-widest text-emerald-500/70 mt-1">Enabled</span>
            </div>
            <div className="flex flex-col items-center justify-center rounded-2xl border border-border/40 bg-card/80 p-5 shadow-sm backdrop-blur-sm ring-1 ring-inset ring-border/10">
              <span className="text-[28px] font-black tracking-tight text-muted-foreground/50">{totalCount - enabledCount}</span>
              <span className="text-[12px] font-bold uppercase tracking-widest text-muted-foreground mt-1">Disabled</span>
            </div>
          </div>
        )}

        {/* ── Skills List ─────────────────────────────────────── */}
        <div className="space-y-3">
          {skills.length === 0 && (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/50 bg-card/30 py-20 backdrop-blur-sm">
              <ZapIcon className="size-10 text-muted-foreground/30" />
              <p className="mt-3 text-[14px] font-medium text-muted-foreground/70">No skills found</p>
              <p className="mt-1 text-xs text-muted-foreground/50">Click Reload to scan skill folders</p>
            </div>
          )}
          {skills.map((skill, idx) => {
            const isExpanded = expandedSkill === skill.name;
            return (
              <div key={skill.name}
                className="overflow-hidden rounded-2xl border border-border/40 bg-card/80 shadow-sm backdrop-blur-sm ring-1 ring-inset ring-border/10 transition-all hover:-translate-y-0.5 hover:shadow-md hover:border-primary/30 animate-in fade-in duration-300"
                style={{ animationDelay: `${idx * 40}ms` }}>
                {/* Skill header */}
                <div className="flex items-center gap-4 px-5 py-4">
                  <button onClick={() => handleExpand(skill.name)}
                    className="flex size-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent transition-colors">
                    {isExpanded ? <ChevronDownIcon className="size-4" /> : <ChevronRightIcon className="size-4" />}
                  </button>
                  <div className={cn(
                    "flex size-11 shrink-0 items-center justify-center rounded-xl transition-all shadow-inner",
                    skill.enabled ? "bg-gradient-to-br from-amber-500/10 to-amber-500/5" : "bg-muted/50",
                  )}>
                    <ZapIcon className={cn("size-5", skill.enabled ? "text-amber-500" : "text-muted-foreground/50")} />
                  </div>
                  <div className="flex-1 min-w-0 px-1">
                    <p className="text-[15px] font-bold tracking-tight">{skill.name}</p>
                    {skill.description && (
                      <p className="text-[12px] font-medium text-muted-foreground/80 truncate mt-0.5">{skill.description}</p>
                    )}
                  </div>
                  <button onClick={() => handleToggle(skill.name, skill.enabled)}
                    className={cn("flex size-9 items-center justify-center rounded-xl transition-all shadow-sm",
                      skill.enabled ? "text-emerald-500 bg-emerald-500/10 hover:bg-emerald-500/20" : "text-muted-foreground bg-card hover:bg-muted/80")}
                    title={skill.enabled ? "Disable" : "Enable"}>
                    {skill.enabled ? <PowerIcon className="size-4" /> : <PowerOffIcon className="size-4" />}
                  </button>
                </div>

                {/* Expanded content */}
                {isExpanded && (
                  <div className="border-t border-border/20 bg-card/40 px-6 py-5 space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
                    <div className="flex items-center gap-2 text-[12px] font-medium text-muted-foreground">
                      <FolderIcon className="size-3.5 opacity-70" />
                      <span className="font-mono truncate">{skill.folderPath}</span>
                    </div>
                    {loadingContent ? (
                      <div className="flex items-center gap-2 py-5 text-[14px] font-medium text-muted-foreground">
                        <Loader2Icon className="size-4 animate-spin" /> Loading content…
                      </div>
                    ) : (
                      <div className="relative">
                        <div className="absolute left-4 top-4">
                          <BookOpenIcon className="size-4 text-primary/30" />
                        </div>
                        <pre className="max-h-80 overflow-auto rounded-xl border border-border/30 bg-card/60 p-4 pl-12 text-[12px] leading-relaxed font-mono whitespace-pre-wrap shadow-inner custom-scrollbar">
                          {skillContent}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
