"use client";

/**
 * ModelsTab — Provider & model configuration with premium design.
 */

import { useState, useEffect, useCallback } from "react";
import {
  CpuIcon,
  PlusIcon,
  Trash2Icon,
  ShieldCheckIcon,
  Loader2Icon,
  RotateCcwIcon,
  KeyIcon,
  CheckCircle2Icon,
  XCircleIcon,
  SaveIcon,
  SparklesIcon,
  ThermometerIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { tabsApi } from "@/lib/api/tabs-api";
import type {
  Provider,
  ProviderType,
  AgentKey,
  AgentModelConfig,
  ModelConfigMap,
} from "@/lib/types/tabs";
import { cn } from "@/lib/utils";

const PROVIDER_OPTIONS: { value: ProviderType; label: string; color: string }[] = [
  { value: "openai", label: "OpenAI", color: "text-emerald-600" },
  { value: "gemini", label: "Google Gemini", color: "text-blue-500" },
  { value: "anthropic", label: "Anthropic", color: "text-orange-500" },
];

const AGENT_KEYS: { key: AgentKey; label: string; description: string; icon: typeof CpuIcon }[] = [
  { key: "chat", label: "Chat", description: "Main conversation model", icon: CpuIcon },
  { key: "rag", label: "RAG / Documents", description: "Document retrieval & analysis", icon: CpuIcon },
  { key: "search", label: "Search", description: "Web search agent", icon: CpuIcon },
  { key: "planning", label: "Planning", description: "Task planning agent", icon: CpuIcon },
];

export function ModelsTab() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [loadingProviders, setLoadingProviders] = useState(true);
  const [newProviderType, setNewProviderType] = useState<ProviderType>("openai");
  const [newApiKey, setNewApiKey] = useState("");
  const [addingProvider, setAddingProvider] = useState(false);
  const [validating, setValidating] = useState<string | null>(null);
  const [validationResult, setValidationResult] = useState<{ type: string; success: boolean } | null>(null);

  const [modelConfig, setModelConfig] = useState<ModelConfigMap>({});
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [configSaved, setConfigSaved] = useState(false);
  const [availableModels, setAvailableModels] = useState<Record<string, string[]>>({});

  const loadProviders = useCallback(async () => {
    try {
      const result = await tabsApi.getProviders();
      setProviders(Array.isArray(result) ? result : []);
    }
    catch (err) { console.error("Failed to load providers:", err); }
    finally { setLoadingProviders(false); }
  }, []);

  const loadModelConfig = useCallback(async () => {
    try { setModelConfig(await tabsApi.getModelConfig()); }
    catch (err) { console.error("Failed to load model config:", err); }
    finally { setLoadingConfig(false); }
  }, []);

  useEffect(() => { loadProviders(); loadModelConfig(); }, [loadProviders, loadModelConfig]);

  useEffect(() => {
    for (const p of providers) {
      if (!availableModels[p.provider_type]) {
        tabsApi.getProviderModels(p.provider_type)
          .then((models) => setAvailableModels((prev) => ({ ...prev, [p.provider_type]: models })))
          .catch(() => {});
      }
    }
  }, [providers, availableModels]);

  const handleAddProvider = async () => {
    if (!newApiKey.trim()) return;
    setAddingProvider(true);
    try {
      await tabsApi.createProvider({ provider_type: newProviderType, api_key: newApiKey.trim(), is_default: providers.length === 0 });
      setNewApiKey("");
      await loadProviders();
    } catch (err) { console.error("Failed to add provider:", err); }
    finally { setAddingProvider(false); }
  };

  const handleDeleteProvider = async (pt: ProviderType) => {
    try { await tabsApi.deleteProvider(pt); await loadProviders(); }
    catch (err) { console.error("Failed to delete:", err); }
  };

  const handleValidateProvider = async (pt: ProviderType) => {
    setValidating(pt); setValidationResult(null);
    try { await tabsApi.validateProvider(pt); setValidationResult({ type: pt, success: true }); }
    catch { setValidationResult({ type: pt, success: false }); }
    finally { setValidating(null); }
  };

  const handleUpdateAgentConfig = (agent: AgentKey, field: keyof AgentModelConfig, value: string | number) => {
    setModelConfig((prev) => ({ ...prev, [agent]: { ...prev[agent], [field]: value } }));
  };

  const handleSaveConfig = async () => {
    setSavingConfig(true); setConfigSaved(false);
    try { setModelConfig(await tabsApi.updateModelConfig(modelConfig)); setConfigSaved(true); setTimeout(() => setConfigSaved(false), 3000); }
    catch (err) { console.error("Failed to save:", err); }
    finally { setSavingConfig(false); }
  };

  const handleResetConfig = async () => {
    setSavingConfig(true);
    try { setModelConfig(await tabsApi.resetModelConfig()); }
    catch (err) { console.error("Failed to reset:", err); }
    finally { setSavingConfig(false); }
  };

  if (loadingProviders || loadingConfig) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2Icon className="size-8 animate-spin text-primary/60" />
          <p className="text-sm text-muted-foreground">Loading model settings…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/[0.03] via-background to-background custom-scrollbar">
      <div className="mx-auto flex w-full max-w-3xl flex-col space-y-10 px-6 py-10 md:px-8">
        {/* ── Header ──────────────────────────────────────────── */}
        <div>
          <h2 className="text-xl font-bold tracking-tight">Models & Providers</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Configure API keys and model preferences
          </p>
        </div>

        {/* ═══════════════════════════════════════════════════════
            Provider Keys
            ═══════════════════════════════════════════════════════ */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <div className="flex size-7 items-center justify-center rounded-lg bg-amber-500/10">
              <KeyIcon className="size-3.5 text-amber-500" />
            </div>
            <h3 className="text-sm font-bold uppercase tracking-wider">API Keys</h3>
          </div>

          {/* Existing providers */}
          <div className="space-y-3">
            {providers.length === 0 && (
              <div className="rounded-2xl border border-dashed border-border/50 bg-card/30 py-10 text-center backdrop-blur-sm">
                <p className="text-[14px] font-medium text-muted-foreground/70">No providers configured yet</p>
              </div>
            )}
            {providers.map((p) => {
              const pCfg = PROVIDER_OPTIONS.find((o) => o.value === p.provider_type);
              return (
                <div key={p.id} className="group flex items-center gap-4 rounded-2xl border border-border/40 bg-card/80 px-5 py-4 shadow-sm backdrop-blur-sm ring-1 ring-inset ring-border/10 transition-all hover:-translate-y-0.5 hover:shadow-md hover:border-primary/30">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary/10 to-primary/5 shadow-inner">
                    <SparklesIcon className={cn("size-5", pCfg?.color ?? "text-primary")} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[14px] font-bold tracking-tight capitalize">{pCfg?.label ?? p.provider_type}</p>
                    <p className="text-[12px] text-muted-foreground/80 font-mono mt-0.5">•••{p.key_preview}</p>
                  </div>
                  {validationResult?.type === p.provider_type && (
                    <div className={cn(
                      "flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
                      validationResult.success ? "bg-emerald-500/10 text-emerald-500" : "bg-red-500/10 text-red-500",
                    )}>
                      {validationResult.success ? <CheckCircle2Icon className="size-3" /> : <XCircleIcon className="size-3" />}
                      {validationResult.success ? "Valid" : "Invalid"}
                    </div>
                  )}
                  <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                    <Button variant="ghost" size="icon" className="size-9 rounded-xl hover:bg-primary/10" onClick={() => handleValidateProvider(p.provider_type)}
                      disabled={validating === p.provider_type}>
                      {validating === p.provider_type ? <Loader2Icon className="size-4 animate-spin text-primary" /> : <ShieldCheckIcon className="size-4 text-primary" />}
                    </Button>
                    <Button variant="ghost" size="icon" className="size-9 rounded-xl text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                      onClick={() => handleDeleteProvider(p.provider_type)}>
                      <Trash2Icon className="size-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Add new */}
          <div className="flex gap-3 rounded-2xl border border-border/40 bg-card/60 p-3 shadow-sm backdrop-blur-sm ring-1 ring-inset ring-border/20">
            <select value={newProviderType} onChange={(e) => setNewProviderType(e.target.value as ProviderType)}
              className="h-11 rounded-xl border border-border/50 bg-background/50 px-3 text-[14px] font-medium outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/20 transition-all">
              {PROVIDER_OPTIONS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
            <Input type="password" placeholder="Paste your API key here" value={newApiKey}
              onChange={(e) => setNewApiKey(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAddProvider()}
              className="flex-1 h-11 rounded-xl bg-background/50 border-border/50 text-[14px] shadow-sm transition-all focus:border-primary/50 focus:bg-background focus:ring-2 focus:ring-primary/20" />
            <Button onClick={handleAddProvider} disabled={addingProvider || !newApiKey.trim()}
              className="h-11 gap-2 rounded-xl px-5 shadow-sm hover:scale-105 transition-all">
              {addingProvider ? <Loader2Icon className="size-4 animate-spin" /> : <PlusIcon className="size-4" />}
              Add Provider
            </Button>
          </div>
        </section>

        {/* ═══════════════════════════════════════════════════════
            Model Configuration
            ═══════════════════════════════════════════════════════ */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <div className="flex size-7 items-center justify-center rounded-lg bg-primary/10">
              <CpuIcon className="size-3.5 text-primary" />
            </div>
            <h3 className="text-sm font-bold uppercase tracking-wider">Model Configuration</h3>
          </div>

          <div className="space-y-3">
            {AGENT_KEYS.map(({ key, label, description }) => {
              const agentCfg = modelConfig[key] ?? { provider: "", model: "", temperature: 0.7 };
              const modelsForProvider = availableModels[agentCfg.provider] ?? [];

              return (
                <div key={key} className="rounded-2xl border border-border/40 bg-card/60 shadow-sm overflow-hidden backdrop-blur-sm ring-1 ring-inset ring-border/20 transition-all hover:border-primary/30 hover:shadow-md hover:-translate-y-0.5">
                  <div className="border-b border-border/20 bg-gradient-to-r from-card/40 to-transparent px-5 py-3.5">
                    <p className="text-[14px] font-bold tracking-tight">{label}</p>
                    <p className="text-[12px] font-medium text-muted-foreground/80 mt-0.5">{description}</p>
                  </div>
                  <div className="grid grid-cols-[1fr_2fr_100px] gap-4 p-5">
                    <div>
                      <label className="mb-2 block text-[11px] font-bold text-muted-foreground uppercase tracking-widest">Provider</label>
                      <select value={agentCfg.provider}
                        onChange={(e) => handleUpdateAgentConfig(key, "provider", e.target.value)}
                        className="h-10 w-full rounded-xl border border-border/50 bg-background/50 px-3 text-[14px] outline-none transition-all focus:border-primary/50 focus:ring-2 focus:ring-primary/20">
                        <option value="">Select…</option>
                        {providers.map((p) => <option key={p.provider_type} value={p.provider_type}>{p.provider_type}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="mb-2 block text-[11px] font-bold text-muted-foreground uppercase tracking-widest">Model</label>
                      {modelsForProvider.length > 0 ? (
                        <select value={agentCfg.model}
                          onChange={(e) => handleUpdateAgentConfig(key, "model", e.target.value)}
                          className="h-10 w-full rounded-xl border border-border/50 bg-background/50 px-3 text-[14px] outline-none transition-all focus:border-primary/50 focus:ring-2 focus:ring-primary/20">
                          <option value="">Select…</option>
                          {modelsForProvider.map((m) => <option key={m} value={m}>{m}</option>)}
                        </select>
                      ) : (
                        <Input value={agentCfg.model}
                          onChange={(e) => handleUpdateAgentConfig(key, "model", e.target.value)}
                          placeholder="gpt-4o-mini" className="h-10 rounded-xl bg-background/50 text-[14px] transition-all focus:border-primary/50 focus:ring-2 focus:ring-primary/20" />
                      )}
                    </div>
                    <div>
                      <label className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-muted-foreground uppercase tracking-widest">
                        <ThermometerIcon className="size-3.5 text-orange-500/70" /> Temp
                      </label>
                      <Input type="number" min={0} max={2} step={0.1} value={agentCfg.temperature}
                        onChange={(e) => handleUpdateAgentConfig(key, "temperature", parseFloat(e.target.value) || 0)}
                        className="h-10 rounded-xl bg-background/50 text-[14px] transition-all focus:border-primary/50 focus:ring-2 focus:ring-primary/20" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-3 pt-2">
            <Button onClick={handleSaveConfig} disabled={savingConfig} className="gap-2 rounded-full bg-gradient-to-r from-primary to-primary/80 px-7 font-semibold shadow-lg shadow-primary/25 transition-all hover:scale-105 hover:shadow-primary/40 disabled:opacity-50 disabled:hover:scale-100">
              {savingConfig ? <Loader2Icon className="size-4 animate-spin" /> : <SaveIcon className="size-4" />}
              Save Configuration
            </Button>
            <Button variant="outline" onClick={handleResetConfig} disabled={savingConfig}
              className="gap-1.5 rounded-full text-muted-foreground">
              <RotateCcwIcon className="size-4" />
              Reset
            </Button>
            {configSaved && (
              <span className="flex items-center gap-1 text-xs font-medium text-emerald-500 animate-in fade-in duration-300">
                <span className="size-1.5 rounded-full bg-emerald-500" />
                Saved
              </span>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
