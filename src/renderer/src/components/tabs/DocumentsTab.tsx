"use client";

/**
 * DocumentsTab — Document management with premium design.
 *
 * Features:
 *   - Gradient upload dropzone with animated border
 *   - Document cards with file type icons and status indicators
 *   - Smooth animations and transitions
 */

import { useState, useEffect, useCallback, useRef } from "react";
import {
  FileTextIcon,
  UploadCloudIcon,
  Trash2Icon,
  PencilIcon,
  CheckIcon,
  XIcon,
  Loader2Icon,
  FileIcon,
  AlertTriangleIcon,
  CheckCircle2Icon,
  FileTypeIcon,
  FileType2Icon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { tabsApi } from "@/lib/api/tabs-api";
import type { Document as DocType, DocumentStatus } from "@/lib/types/tabs";
import { cn } from "@/lib/utils";

const ACCEPTED_TYPES = ".txt,.pdf,.docx";

const STATUS_MAP: Record<
  DocumentStatus,
  { label: string; icon: typeof Loader2Icon; color: string; bgColor: string; animate?: boolean }
> = {
  1: {
    label: "Processing",
    icon: Loader2Icon,
    color: "text-blue-500",
    bgColor: "bg-blue-500/10",
    animate: true,
  },
  2: {
    label: "Ready",
    icon: CheckCircle2Icon,
    color: "text-emerald-500",
    bgColor: "bg-emerald-500/10",
  },
  3: {
    label: "Failed",
    icon: AlertTriangleIcon,
    color: "text-red-500",
    bgColor: "bg-red-500/10",
  },
};

function getFileIcon(filename: string) {
  const ext = filename.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "pdf":
      return { icon: FileType2Icon, color: "text-red-500", bg: "bg-red-500/10" };
    case "docx":
    case "doc":
      return { icon: FileTypeIcon, color: "text-blue-600", bg: "bg-blue-600/10" };
    default:
      return { icon: FileTextIcon, color: "text-slate-500", bg: "bg-slate-500/10" };
  }
}

interface DocumentsTabProps {
  conversationId: string;
}

export function DocumentsTab({ conversationId }: DocumentsTabProps) {
  const [documents, setDocuments] = useState<DocType[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    if (!conversationId) return;
    try {
      const result = await tabsApi.getDocuments(conversationId);
      const docs = result?.documents;
      setDocuments(Array.isArray(docs) ? docs : []);
    } catch (err) {
      console.error("Failed to load documents:", err);
    } finally {
      setLoading(false);
    }
  }, [conversationId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    const processingDocs = documents.filter((d) => d.status === 1);
    if (processingDocs.length === 0) return;
    const interval = setInterval(() => refresh(), 3000);
    return () => clearInterval(interval);
  }, [documents, refresh]);

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        await tabsApi.uploadDocument(conversationId, file);
      }
      await refresh();
    } catch (err) {
      console.error("Failed to upload:", err);
    } finally {
      setUploading(false);
    }
  };

  const handleRename = async (docId: string) => {
    if (!editName.trim()) return;
    try {
      await tabsApi.updateDocument(docId, { filename: editName.trim() });
      setEditingId(null);
      await refresh();
    } catch (err) {
      console.error("Failed to rename:", err);
    }
  };

  const handleDelete = async (docId: string) => {
    try {
      await tabsApi.deleteDocument(docId);
      await refresh();
    } catch (err) {
      console.error("Failed to delete:", err);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    handleUpload(e.dataTransfer.files);
  };

  if (loading) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2Icon className="size-8 animate-spin text-primary/60" />
          <p className="text-sm text-muted-foreground">Loading documents…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/[0.03] via-background to-background custom-scrollbar">
      <div className="mx-auto flex w-full max-w-3xl flex-col space-y-8 px-6 py-10 md:px-8">
        {/* ── Header ──────────────────────────────────────────── */}
        <div>
          <h2 className="text-xl font-bold tracking-tight">Documents</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Upload and manage files for RAG context •{" "}
            <span className="font-medium text-foreground/70">
              {documents.length} document{documents.length !== 1 ? "s" : ""}
            </span>
          </p>
        </div>

        {/* ── Upload Dropzone ─────────────────────────────────── */}
        <div
          className={cn(
            "group relative flex cursor-pointer flex-col items-center justify-center gap-4 rounded-3xl border border-dashed border-border/40 bg-card/60 p-12 transition-all duration-300 backdrop-blur-sm shadow-sm ring-1 ring-inset ring-border/20",
            dragOver
              ? "border-primary bg-primary/5 shadow-xl shadow-primary/10 scale-[1.02]"
              : "hover:border-primary/40 hover:bg-card/80 hover:shadow-md",
          )}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_TYPES}
            multiple
            className="hidden"
            onChange={(e) => handleUpload(e.target.files)}
          />
          <div className={cn(
            "flex size-14 items-center justify-center rounded-2xl transition-all duration-300",
            dragOver
              ? "bg-primary/10 text-primary scale-110"
              : "bg-muted/60 text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary",
          )}>
            {uploading ? (
              <Loader2Icon className="size-7 animate-spin" />
            ) : (
              <UploadCloudIcon className="size-7" />
            )}
          </div>
          <div className="text-center">
            <p className="text-sm font-semibold">
              {uploading ? "Uploading files…" : "Drop files here or click to browse"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Supports PDF, DOCX, and TXT files
            </p>
          </div>
        </div>

        {/* ── Document List ───────────────────────────────────── */}
        <div className="flex flex-col space-y-4">
          {documents.length === 0 && (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/50 bg-card/30 py-20 backdrop-blur-sm">
              <FileIcon className="size-10 text-muted-foreground/30" />
              <p className="mt-3 text-sm font-medium text-muted-foreground/70">
                No documents yet
              </p>
              <p className="mt-1 text-xs text-muted-foreground/50">
                Upload files above to add context for your conversations
              </p>
            </div>
          )}
          {documents.map((doc, idx) => {
            const statusCfg = STATUS_MAP[doc.status];
            const StatusIcon = statusCfg.icon;
            const fileCfg = getFileIcon(doc.filename);
            const FileIconComp = fileCfg.icon;
            const isEditing = editingId === doc.id;

            return (
              <div
                key={doc.id}
                className="group flex items-center gap-4 rounded-2xl border border-border/40 bg-card/80 px-5 py-4 shadow-sm backdrop-blur-sm ring-1 ring-inset ring-border/10 transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md animate-in fade-in"
                style={{ animationDelay: `${idx * 40}ms` }}
              >
                {/* File type icon */}
                <div className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", fileCfg.bg)}>
                  <FileIconComp className={cn("size-5", fileCfg.color)} />
                </div>

                {/* File info */}
                {isEditing ? (
                  <div className="flex flex-1 items-center gap-1.5">
                    <Input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleRename(doc.id);
                        if (e.key === "Escape") setEditingId(null);
                      }}
                      className="h-8 rounded-lg text-sm"
                      autoFocus
                    />
                    <Button variant="ghost" size="icon" className="size-7 rounded-lg" onClick={() => handleRename(doc.id)}>
                      <CheckIcon className="size-3.5 text-emerald-500" />
                    </Button>
                    <Button variant="ghost" size="icon" className="size-7 rounded-lg" onClick={() => setEditingId(null)}>
                      <XIcon className="size-3.5" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex-1 min-w-0">
                    <p className="truncate text-sm font-medium">{doc.filename}</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {new Date(doc.upload_time).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                )}

                {/* Status badge */}
                <div className={cn(
                  "flex items-center gap-1.5 rounded-full px-2.5 py-1",
                  statusCfg.bgColor,
                )}>
                  <StatusIcon className={cn("size-3", statusCfg.color, statusCfg.animate && "animate-spin")} />
                  <span className={cn("text-[11px] font-medium", statusCfg.color)}>
                    {statusCfg.label}
                  </span>
                </div>

                {/* Actions */}
                {!isEditing && (
                  <div className="flex shrink-0 gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                    <button
                      onClick={(e) => { e.stopPropagation(); setEditingId(doc.id); setEditName(doc.filename); }}
                      className="rounded-lg p-1.5 text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                      title="Rename"
                    >
                      <PencilIcon className="size-3.5" />
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleDelete(doc.id); }}
                      className="rounded-lg p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                      title="Delete"
                    >
                      <Trash2Icon className="size-3.5" />
                    </button>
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
