'use client'

/**
 * PlanningTab — Task plan management for the current conversation.
 *
 * Premium design with:
 *   - Gradient progress ring + stats cards
 *   - Elegant task cards with status animations
 *   - Polished AI generate and manual add forms
 */

import { useState, useEffect, useCallback } from 'react'
import {
  ListChecksIcon,
  SparklesIcon,
  Trash2Icon,
  CheckCircle2Icon,
  CircleDotIcon,
  CircleIcon,
  SkipForwardIcon,
  Loader2Icon,
  TargetIcon,
  TrendingUpIcon,
  ClockIcon,
  ArrowRightIcon
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { tabsApi } from '@/lib/api/tabs-api'
import type { TaskPlan, PlanningStatus, TaskStatus } from '@/lib/types/tabs'
import { cn } from '@/lib/utils'

const STATUS_CONFIG: Record<
  TaskStatus,
  { label: string; icon: typeof CircleIcon; color: string; bgColor: string }
> = {
  pending: {
    label: 'Pending',
    icon: CircleIcon,
    color: 'text-slate-400',
    bgColor: 'bg-slate-400/10'
  },
  in_progress: {
    label: 'In Progress',
    icon: CircleDotIcon,
    color: 'text-blue-500',
    bgColor: 'bg-blue-500/10'
  },
  completed: {
    label: 'Completed',
    icon: CheckCircle2Icon,
    color: 'text-emerald-500',
    bgColor: 'bg-emerald-500/10'
  },
  skipped: {
    label: 'Skipped',
    icon: SkipForwardIcon,
    color: 'text-amber-500',
    bgColor: 'bg-amber-500/10'
  }
}

const NEXT_STATUS: Record<TaskStatus, TaskStatus> = {
  pending: 'in_progress',
  in_progress: 'completed',
  completed: 'pending',
  skipped: 'pending'
}

interface PlanningTabProps {
  conversationId: string
}

export function PlanningTab({ conversationId }: PlanningTabProps) {
  const [tasks, setTasks] = useState<TaskPlan[]>([])
  const [status, setStatus] = useState<PlanningStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [newTaskText, setNewTaskText] = useState('')
  const [generatePrompt, setGeneratePrompt] = useState('')
  const [showGenerateForm, setShowGenerateForm] = useState(false)

  const refresh = useCallback(async () => {
    if (!conversationId) return
    try {
      const [t, s] = await Promise.all([
        tabsApi.getTaskPlans(conversationId),
        tabsApi.getPlanningStatus(conversationId)
      ])
      setTasks(Array.isArray(t) ? t : [])
      setStatus(s)
    } catch (err) {
      console.error('Failed to load planning data:', err)
    } finally {
      setLoading(false)
    }
  }, [conversationId])

  useEffect(() => {
    refresh()
  }, [refresh])

  const handleGeneratePlan = async () => {
    if (!generatePrompt.trim()) return
    setGenerating(true)
    try {
      await tabsApi.generateTaskPlan(conversationId, generatePrompt.trim())
      setGeneratePrompt('')
      setShowGenerateForm(false)
      await refresh()
    } catch (err) {
      console.error('Failed to generate plan:', err)
    } finally {
      setGenerating(false)
    }
  }

  const handleAddManualTask = async () => {
    if (!newTaskText.trim()) return
    try {
      await tabsApi.createManualTasks(conversationId, [newTaskText.trim()])
      setNewTaskText('')
      await refresh()
    } catch (err) {
      console.error('Failed to add task:', err)
    }
  }

  const handleToggleStatus = async (task: TaskPlan) => {
    const nextStatus = NEXT_STATUS[task.status]
    try {
      await tabsApi.updateTaskPlan(task.id, { status: nextStatus })
      await refresh()
    } catch (err) {
      console.error('Failed to update task status:', err)
    }
  }

  const handleDeleteTask = async (taskId: string) => {
    try {
      await tabsApi.deleteTask(taskId)
      await refresh()
    } catch (err) {
      console.error('Failed to delete task:', err)
    }
  }

  if (loading) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2Icon className="size-8 animate-spin text-primary/60" />
          <p className="text-sm text-muted-foreground">Loading planning data…</p>
        </div>
      </div>
    )
  }

  const progress = status?.progressPercentage ?? 0
  const circumference = 2 * Math.PI * 36
  const strokeDashoffset = circumference - (progress / 100) * circumference

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/[0.03] via-background to-background custom-scrollbar">
      <div className="mx-auto flex w-full max-w-3xl flex-col space-y-8 px-6 py-10 md:px-8">
        {/* ── Header Area ──────────────────────────────────────────── */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight">Planning</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Manage tasks and track project progress
            </p>
          </div>
          <Button
            variant="default"
            size="sm"
            onClick={() => setShowGenerateForm((v) => !v)}
            className="gap-2 rounded-full px-5 font-semibold shadow-md transition-all hover:scale-105"
          >
            <SparklesIcon className="size-3.5" />
            AI Generate
          </Button>
        </div>

        {/* ── Stats Cards ─────────────────────────────────────── */}
        {status && status.totalTasks > 0 && (
          <div className="grid grid-cols-4 gap-4">
            {/* Progress Ring */}
            <div className="col-span-1 flex flex-col items-center justify-center rounded-2xl border border-border/40 bg-card/60 p-5 shadow-sm backdrop-blur-xl ring-1 ring-inset ring-border/20">
              <svg className="size-20 -rotate-90 drop-shadow-sm" viewBox="0 0 80 80">
                <circle
                  cx="40"
                  cy="40"
                  r="36"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="4"
                  className="text-muted/30"
                />
                <circle
                  cx="40"
                  cy="40"
                  r="36"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="4"
                  strokeLinecap="round"
                  className="text-primary transition-all duration-700 ease-out"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                />
              </svg>
              <span className="mt-1.5 text-lg font-bold">{Math.round(progress)}%</span>
            </div>

            {/* Stat items */}
            <StatCard
              icon={ClockIcon}
              label="Pending"
              value={status.pendingTasks}
              color="text-slate-500"
              bgColor="bg-slate-100 dark:bg-slate-500/10"
            />
            <StatCard
              icon={TrendingUpIcon}
              label="In Progress"
              value={status.inProgressTasks}
              color="text-blue-500"
              bgColor="bg-blue-50 dark:bg-blue-500/10"
            />
            <StatCard
              icon={TargetIcon}
              label="Completed"
              value={status.completedTasks}
              color="text-emerald-500"
              bgColor="bg-emerald-50 dark:bg-emerald-500/10"
            />
          </div>
        )}

        {/* ── AI Generate Form ────────────────────────────────── */}
        {showGenerateForm && (
          <div className="overflow-hidden rounded-2xl border border-border/50 bg-card shadow-xl backdrop-blur-xl animate-in fade-in slide-in-from-top-4 duration-500">
            <div className="border-b border-border/30 bg-muted/30 px-6 py-4">
              <p className="text-sm font-bold flex items-center gap-2 tracking-wide text-foreground/90">
                <SparklesIcon className="size-4 text-primary" />
                Generate Plan with AI
              </p>
            </div>
            <div className="p-6 space-y-5">
              <textarea
                placeholder="Describe what you want to accomplish, e.g. Build a REST API with auth, products, and payments"
                value={generatePrompt}
                onChange={(e) => setGeneratePrompt(e.target.value)}
                className="min-h-[100px] w-full resize-none rounded-xl border border-border/50 bg-background/50 p-4 text-sm outline-none transition-all placeholder:text-muted-foreground/40 focus:border-primary/50 focus:bg-background/80 focus:ring-4 focus:ring-primary/10"
                rows={3}
              />
              <div className="flex justify-end gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowGenerateForm(false)}
                  className="rounded-full"
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={handleGeneratePlan}
                  disabled={generating || !generatePrompt.trim()}
                  className="rounded-full gap-1.5 px-5"
                >
                  {generating ? (
                    <Loader2Icon className="size-3.5 animate-spin" />
                  ) : (
                    <SparklesIcon className="size-3.5" />
                  )}
                  Generate
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* ── Task List ───────────────────────────────────────── */}
        <div className="space-y-4">
          {tasks.length === 0 && (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/50 bg-card/30 py-20 backdrop-blur-sm">
              <ListChecksIcon className="size-10 text-muted-foreground/30" />
              <p className="mt-3 text-sm font-medium text-muted-foreground/70">No tasks yet</p>
              <p className="mt-1 text-xs text-muted-foreground/50">
                Use AI Generate or add tasks manually below
              </p>
            </div>
          )}
          {tasks
            .sort((a, b) => a.taskOrder - b.taskOrder)
            .map((task, idx) => {
              const cfg = STATUS_CONFIG[task.status]
              const Icon = cfg.icon
              return (
                <div
                  key={task.id}
                  className={cn(
                    'group flex items-center gap-4 rounded-2xl border border-border/40 bg-card/80 px-5 py-4 shadow-sm backdrop-blur-sm ring-1 ring-inset ring-border/10 transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md',
                    task.status === 'completed' && 'opacity-50 grayscale pt'
                  )}
                  style={{ animationDelay: `${idx * 40}ms` }}
                >
                  <button
                    onClick={() => handleToggleStatus(task)}
                    className={cn(
                      'flex size-8 shrink-0 items-center justify-center rounded-full transition-all duration-200 hover:scale-110',
                      cfg.bgColor,
                      cfg.color
                    )}
                    title={`${cfg.label} → Click to change`}
                  >
                    <Icon className="size-4" />
                  </button>
                  <div className="flex flex-1 flex-col min-w-0">
                    <span
                      className={cn(
                        'text-[14px] font-semibold tracking-tight',
                        task.status === 'completed' && 'line-through text-muted-foreground'
                      )}
                    >
                      {task.description}
                    </span>
                    <span
                      className={cn(
                        'text-[11px] font-medium tracking-wide uppercase mt-1',
                        cfg.color
                      )}
                    >
                      {cfg.label}
                    </span>
                  </div>
                  <button
                    onClick={() => handleDeleteTask(task.id)}
                    className="shrink-0 rounded-full p-1.5 text-transparent transition-all group-hover:text-muted-foreground/40 hover:!text-destructive hover:bg-destructive/10"
                    title="Delete task"
                  >
                    <Trash2Icon className="size-3.5" />
                  </button>
                </div>
              )
            })}
        </div>

        {/* ── Add Manual Task ─────────────────────────────────── */}
        <div className="pt-2 pb-10">
          <div className="relative flex w-full group">
            <Input
              placeholder="Add a new task…"
              value={newTaskText}
              onChange={(e) => setNewTaskText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddManualTask()}
              className="h-12 rounded-2xl border-border/40 bg-card/80 pl-5 pr-14 text-[14px] shadow-sm backdrop-blur-sm ring-1 ring-inset ring-border/20 transition-all focus:border-primary/50 focus:bg-card focus:shadow-md"
            />
            <Button
              variant="default"
              size="icon"
              onClick={handleAddManualTask}
              disabled={!newTaskText.trim()}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 size-9 rounded-xl shadow-md transition-all hover:scale-105 disabled:opacity-30 disabled:hover:scale-100"
            >
              <ArrowRightIcon className="size-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Stat Card ────────────────────────────────────────────────────────────────

function StatCard({
  icon: Icon,
  label,
  value,
  color,
  bgColor
}: {
  icon: typeof ClockIcon
  label: string
  value: number
  color: string
  bgColor: string
}) {
  return (
    <div className="relative overflow-hidden flex flex-col items-center justify-center rounded-2xl border border-border/40 bg-card/60 p-5 shadow-sm backdrop-blur-sm ring-1 ring-inset ring-border/20 transition-all hover:-translate-y-0.5 hover:shadow-md hover:border-primary/30">
      <div
        className={cn(
          'flex size-10 items-center justify-center rounded-full shadow-inner',
          bgColor
        )}
      >
        <Icon className={cn('size-4.5 drop-shadow-sm', color)} />
      </div>
      <span className="mt-3 text-2xl font-black tracking-tighter">{value}</span>
      <span className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">
        {label}
      </span>
    </div>
  )
}
