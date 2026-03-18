"use client";

/**
 * McpConfigTab — MCP server management with premium design.
 */

import { useState, useEffect, useCallback } from "react";
import {
  ServerIcon,
  PlusIcon,
  Trash2Icon,
  ChevronDownIcon,
  ChevronRightIcon,
  Loader2Icon,
  WrenchIcon,
  LinkIcon,
  TerminalIcon,
  PlayIcon,
  PowerIcon,
  PowerOffIcon,
  GlobeIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { tabsApi } from "@/lib/api/tabs-api";
import type { McpServer, McpTool } from "@/lib/types/tabs";
import { cn } from "@/lib/utils";

type AddMode = "config" | "url";

export function McpConfigTab() {
  const [servers, setServers] = useState<McpServer[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [addMode, setAddMode] = useState<AddMode>("url");
  const [adding, setAdding] = useState(false);

  const [urlInput, setUrlInput] = useState("");
  const [urlName, setUrlName] = useState("");

  const [cfgName, setCfgName] = useState("");
  const [cfgTransport, setCfgTransport] = useState("stdio");
  const [cfgCommand, setCfgCommand] = useState("");
  const [cfgArgs, setCfgArgs] = useState("");
  const [cfgDescription, setCfgDescription] = useState("");

  const [expandedServer, setExpandedServer] = useState<string | null>(null);
  const [tools, setTools] = useState<McpTool[]>([]);
  const [loadingTools, setLoadingTools] = useState(false);
  const [executingTool, setExecutingTool] = useState<string | null>(null);
  const [toolResult, setToolResult] = useState<{ toolName: string; result: unknown } | null>(null);

  const refresh = useCallback(async () => {
    try {
      const result = await tabsApi.getMcpServers();
      setServers(Array.isArray(result) ? result : []);
    }
    catch (err) { console.error("Failed to load servers:", err); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const handleToggle = async (name: string, enabled: boolean) => {
    try { await tabsApi.toggleMcpServer(name, !enabled); await refresh(); }
    catch (err) { console.error("Failed to toggle:", err); }
  };

  const handleDelete = async (name: string) => {
    try { await tabsApi.deleteMcpServer(name); if (expandedServer === name) setExpandedServer(null); await refresh(); }
    catch (err) { console.error("Failed to delete:", err); }
  };

  const handleAddFromUrl = async () => {
    if (!urlInput.trim()) return;
    setAdding(true);
    try { await tabsApi.createMcpServerFromUrl({ url: urlInput.trim(), name: urlName.trim() || undefined, enabled: true }); setUrlInput(""); setUrlName(""); setShowAddForm(false); await refresh(); }
    catch (err) { console.error("Failed to add:", err); }
    finally { setAdding(false); }
  };

  const handleAddConfig = async () => {
    if (!cfgName.trim() || !cfgCommand.trim()) return;
    setAdding(true);
    try {
      await tabsApi.createMcpServer({ name: cfgName.trim(), transport: cfgTransport, command: cfgCommand.trim(), args: cfgArgs.split(",").map((a) => a.trim()).filter(Boolean), enabled: true, description: cfgDescription.trim() || undefined });
      setCfgName(""); setCfgCommand(""); setCfgArgs(""); setCfgDescription(""); setShowAddForm(false); await refresh();
    } catch (err) { console.error("Failed to add:", err); }
    finally { setAdding(false); }
  };

  const handleExpandServer = async (name: string) => {
    if (expandedServer === name) { setExpandedServer(null); return; }
    setExpandedServer(name); setLoadingTools(true); setToolResult(null);
    try { setTools(await tabsApi.getMcpTools(name)); }
    catch (err) { console.error("Failed to load tools:", err); }
    finally { setLoadingTools(false); }
  };

  const handleExecuteTool = async (toolName: string) => {
    setExecutingTool(toolName); setToolResult(null);
    try { const r = await tabsApi.executeMcpTool(toolName); setToolResult({ toolName, result: r }); }
    catch (err) { console.error("Failed to execute:", err); }
    finally { setExecutingTool(null); }
  };

  if (loading) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2Icon className="size-8 animate-spin text-primary/60" />
          <p className="text-sm text-muted-foreground">Loading MCP servers…</p>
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
            <h2 className="text-xl font-bold tracking-tight">MCP Config</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Manage Model Context Protocol servers •{" "}
              <span className="font-medium text-foreground/70">{servers.length} server{servers.length !== 1 ? "s" : ""}</span>
            </p>
          </div>
          <Button variant="default" size="sm" onClick={() => setShowAddForm((v) => !v)}
            className="gap-2 rounded-full bg-gradient-to-r from-primary to-primary/80 px-5 font-semibold shadow-lg shadow-primary/25 transition-all hover:scale-105 hover:shadow-primary/40">
            <PlusIcon className="size-3.5" />
            Add Server
          </Button>
        </div>

        {/* ── Add Server Form ─────────────────────────────────── */}
        {showAddForm && (
          <div className="overflow-hidden rounded-2xl border border-border/40 bg-card/80 shadow-2xl backdrop-blur-2xl animate-in fade-in slide-in-from-top-4 duration-500">
            <div className="flex gap-2 border-b border-border/30 bg-muted/30 px-5 py-3.5">
              <button onClick={() => setAddMode("url")}
                className={cn("flex items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-bold tracking-wide transition-all",
                  addMode === "url" ? "bg-primary text-primary-foreground shadow-sm scale-105" : "text-muted-foreground hover:text-foreground hover:bg-background/50")}>
                <LinkIcon className="size-3.5" /> From URL / npx
              </button>
              <button onClick={() => setAddMode("config")}
                className={cn("flex items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-bold tracking-wide transition-all",
                  addMode === "config" ? "bg-primary text-primary-foreground shadow-sm scale-105" : "text-muted-foreground hover:text-foreground hover:bg-background/50")}>
                <TerminalIcon className="size-3.5" /> Manual Config
              </button>
            </div>
            <div className="p-6 space-y-4">
              {addMode === "url" ? (
                <>
                  <Input placeholder="npx @smithery/cli@latest run @ThinkFar/clear-thought-mcp" value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)} className="h-11 rounded-xl bg-background/50 border-border/50 text-[14px] shadow-sm transition-all focus:border-primary/50 focus:bg-background focus:ring-2 focus:ring-primary/20" />
                  <Input placeholder="Server name (optional)" value={urlName}
                    onChange={(e) => setUrlName(e.target.value)} className="h-11 rounded-xl bg-background/50 border-border/50 text-[14px] shadow-sm transition-all focus:border-primary/50 focus:bg-background focus:ring-2 focus:ring-primary/20" />
                </>
              ) : (
                <>
                  <Input placeholder="Server name" value={cfgName} onChange={(e) => setCfgName(e.target.value)} className="h-11 rounded-xl bg-background/50 border-border/50 text-[14px] shadow-sm transition-all focus:border-primary/50 focus:bg-background focus:ring-2 focus:ring-primary/20" />
                  <div className="flex gap-3">
                    <select value={cfgTransport} onChange={(e) => setCfgTransport(e.target.value)}
                      className="h-11 w-32 rounded-xl border border-border/50 bg-background/50 px-3 text-[14px] outline-none transition-all focus:border-primary/50 focus:ring-2 focus:ring-primary/20">
                      <option value="stdio">stdio</option>
                      <option value="sse">SSE</option>
                    </select>
                    <Input placeholder="Command (e.g. python)" value={cfgCommand}
                      onChange={(e) => setCfgCommand(e.target.value)} className="flex-1 h-11 rounded-xl bg-background/50 border-border/50 text-[14px] shadow-sm transition-all focus:border-primary/50 focus:bg-background focus:ring-2 focus:ring-primary/20" />
                  </div>
                  <Input placeholder="Args (comma-separated)" value={cfgArgs} onChange={(e) => setCfgArgs(e.target.value)} className="h-11 rounded-xl bg-background/50 border-border/50 text-[14px] shadow-sm transition-all focus:border-primary/50 focus:bg-background focus:ring-2 focus:ring-primary/20" />
                  <Input placeholder="Description (optional)" value={cfgDescription} onChange={(e) => setCfgDescription(e.target.value)} className="h-11 rounded-xl bg-background/50 border-border/50 text-[14px] shadow-sm transition-all focus:border-primary/50 focus:bg-background focus:ring-2 focus:ring-primary/20" />
                </>
              )}
              <div className="flex justify-end gap-2 pt-3">
                <Button variant="ghost" size="sm" onClick={() => setShowAddForm(false)} className="rounded-full px-5">Cancel</Button>
                <Button size="sm" onClick={addMode === "url" ? handleAddFromUrl : handleAddConfig} disabled={adding}
                  className="gap-2 rounded-full bg-gradient-to-r from-primary to-primary/80 px-7 font-semibold shadow-lg shadow-primary/25 transition-all hover:scale-105 hover:shadow-primary/40 disabled:opacity-50 disabled:hover:scale-100">
                  {adding && <Loader2Icon className="size-3.5 animate-spin" />}
                  Add Server
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* ── Server List ─────────────────────────────────────── */}
        <div className="space-y-3">
          {servers.length === 0 && (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/50 bg-card/30 py-20 backdrop-blur-sm">
              <ServerIcon className="size-10 text-muted-foreground/30" />
              <p className="mt-3 text-[14px] font-medium text-muted-foreground/70">No MCP servers</p>
              <p className="mt-1 text-xs text-muted-foreground/50">Add a server to extend AI capabilities</p>
            </div>
          )}
          {servers.map((server, idx) => {
            const isExpanded = expandedServer === server.name;
            return (
              <div key={server.name}
                className="overflow-hidden rounded-2xl border border-border/40 bg-card/80 shadow-sm backdrop-blur-sm ring-1 ring-inset ring-border/10 transition-all hover:-translate-y-0.5 hover:shadow-md hover:border-primary/30 animate-in fade-in duration-300"
                style={{ animationDelay: `${idx * 40}ms` }}>
                {/* Server header */}
                <div className="flex items-center gap-3.5 px-5 py-4">
                  <button onClick={() => handleExpandServer(server.name)}
                    className="flex size-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent transition-colors">
                    {isExpanded ? <ChevronDownIcon className="size-4" /> : <ChevronRightIcon className="size-4" />}
                  </button>
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500/10 to-blue-500/5 shadow-inner">
                    <GlobeIcon className="size-5 text-blue-500" />
                  </div>
                  <div className="flex-1 min-w-0 px-2">
                    <p className="text-[14px] font-bold tracking-tight truncate">{server.name}</p>
                    {server.description && (
                      <p className="text-[12px] font-medium text-muted-foreground/80 truncate mt-0.5">{server.description}</p>
                    )}
                  </div>
                  <span className="rounded-full border border-border/40 bg-card/40 px-3 py-1 text-[10px] font-bold text-muted-foreground uppercase tracking-widest shadow-inner">
                    {server.transport}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button onClick={() => handleToggle(server.name, server.enabled)}
                      className={cn("flex size-9 items-center justify-center rounded-xl transition-all shadow-sm",
                        server.enabled ? "text-emerald-500 bg-emerald-500/10 hover:bg-emerald-500/20" : "text-muted-foreground bg-card hover:bg-muted/80")}
                      title={server.enabled ? "Disable" : "Enable"}>
                      {server.enabled ? <PowerIcon className="size-4" /> : <PowerOffIcon className="size-4" />}
                    </button>
                    <button onClick={() => handleDelete(server.name)}
                      className="flex size-9 items-center justify-center rounded-xl text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors bg-card shadow-sm"
                      title="Delete">
                      <Trash2Icon className="size-4" />
                    </button>
                  </div>
                </div>

                {/* Tools panel */}
                {isExpanded && (
                  <div className="border-t border-border/20 bg-card/40 px-6 py-5 space-y-2 animate-in fade-in slide-in-from-top-2 duration-300">
                    <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-3 flex items-center gap-2">
                      <WrenchIcon className="size-3.5" /> Available Tools
                    </p>
                    {loadingTools ? (
                      <div className="flex items-center gap-2 py-4 text-[14px] text-muted-foreground font-medium">
                        <Loader2Icon className="size-4 animate-spin" /> Loading tools…
                      </div>
                    ) : tools.length === 0 ? (
                      <p className="py-4 text-[14px] font-medium text-muted-foreground/70">No tools available</p>
                    ) : (
                      <div className="grid gap-2">
                        {tools.map((tool) => (
                          <div key={tool.name}
                            className="group flex flex-col gap-2 rounded-xl border border-border/30 bg-card/60 p-4 hover:border-primary/30 hover:bg-card hover:shadow-sm transition-all shadow-inner">
                            <div className="flex items-start justify-between min-w-0 w-full gap-3">
                              <div className="flex-1 min-w-0">
                                <p className="text-[13px] font-bold tracking-tight text-primary/90 font-mono">{tool.name}</p>
                                {tool.description && (
                                  <p className="text-[12px] font-medium text-muted-foreground mt-1 line-clamp-2">{tool.description}</p>
                                )}
                              </div>
                              <Button variant="outline" size="sm"
                                className="shrink-0 h-8 text-xs font-bold rounded-lg gap-1.5 border-primary/20 bg-primary/5 text-primary hover:bg-primary hover:text-primary-foreground shadow-sm transition-all"
                                onClick={() => handleExecuteTool(tool.name)}
                                disabled={executingTool === tool.name}>
                                {executingTool === tool.name ? <Loader2Icon className="size-3.5 animate-spin" /> : <PlayIcon className="size-3.5" />}
                                Run Tool
                              </Button>
                            </div>
                            {toolResult?.toolName === tool.name && (
                              <pre className="mt-2 max-h-40 overflow-auto rounded-xl border border-border/50 bg-card p-3.5 text-[11px] font-mono shadow-inner custom-scrollbar">
                                {JSON.stringify(toolResult.result, null, 2)}
                              </pre>
                            )}
                          </div>
                        ))}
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
