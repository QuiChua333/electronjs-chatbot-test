import '@assistant-ui/react-markdown/styles/dot.css'
import 'highlight.js/styles/atom-one-dark.css'

import {
  MarkdownTextPrimitive,
  unstable_memoizeMarkdownComponents as memoizeMarkdownComponents,
  useIsMarkdownCodeBlock
} from '@assistant-ui/react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import { memo, useRef, useState } from 'react'
import { CheckIcon, CopyIcon } from 'lucide-react'
import { cn } from '@renderer/lib/utils'

// ── Copy hook ────────────────────────────────────────────────────────────────────

function useCopyToClipboard(duration = 3000) {
  const [isCopied, setIsCopied] = useState(false)
  const copyToClipboard = (value: string): void => {
    if (!value) return
    navigator.clipboard.writeText(value).then(() => {
      setIsCopied(true)
      setTimeout(() => setIsCopied(false), duration)
    })
  }
  return { isCopied, copyToClipboard }
}

// ── Code block with header ───────────────────────────────────────────────────────

function PreWithHeader({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLPreElement>): React.JSX.Element {
  const { isCopied, copyToClipboard } = useCopyToClipboard()
  const preRef = useRef<HTMLPreElement>(null)

  return (
    <div className="group mt-2.5 overflow-hidden rounded-lg border border-white/10 shadow-[0_6px_28px_rgba(0,0,0,0.5)]">
      <div className="flex items-center justify-between bg-[#21252b] px-3 py-2 text-xs border-b border-white/10">
        <div className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-[#ff5f57]" />
          <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
          <span className="h-3 w-3 rounded-full bg-[#28c840]" />
        </div>
        <button
          onClick={() => copyToClipboard(preRef.current?.textContent ?? '')}
          className={cn(
            'flex cursor-pointer items-center gap-1.5 rounded px-2 py-1 font-medium transition-all duration-200',
            'opacity-0 group-hover:opacity-100',
            isCopied ? 'text-green-400' : 'text-[#636d83] hover:bg-[#2c313c] hover:text-[#abb2bf]'
          )}
        >
          {isCopied ? (
            <>
              <CheckIcon className="h-3.5 w-3.5" />
              <span>Copied!</span>
            </>
          ) : (
            <>
              <CopyIcon className="h-3.5 w-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre
        ref={preRef}
        className={cn(
          'aui-md-pre overflow-x-auto bg-[#282c34] p-4 text-[13px] leading-relaxed',
          className
        )}
        {...props}
      >
        {children}
      </pre>
    </div>
  )
}

// ── Markdown components ──────────────────────────────────────────────────────────

const markdownComponents = memoizeMarkdownComponents({
  h1: ({ className, ...props }) => (
    <h1
      className={cn('aui-md-h1 mb-2 font-semibold text-base first:mt-0 last:mb-0', className)}
      {...props}
    />
  ),
  h2: ({ className, ...props }) => (
    <h2
      className={cn('aui-md-h2 mt-3 mb-1.5 font-semibold text-sm first:mt-0 last:mb-0', className)}
      {...props}
    />
  ),
  h3: ({ className, ...props }) => (
    <h3
      className={cn('aui-md-h3 mt-2.5 mb-1 font-semibold text-sm first:mt-0 last:mb-0', className)}
      {...props}
    />
  ),
  p: ({ className, ...props }) => (
    <p
      className={cn('aui-md-p my-2.5 leading-normal first:mt-0 last:mb-0', className)}
      {...props}
    />
  ),
  a: ({ className, ...props }) => (
    <a
      className={cn(
        'aui-md-a text-primary underline underline-offset-2 hover:text-primary/80',
        className
      )}
      {...props}
    />
  ),
  blockquote: ({ className, ...props }) => (
    <blockquote
      className={cn(
        'aui-md-blockquote my-2.5 border-muted-foreground/30 border-l-2 pl-3 text-muted-foreground italic',
        className
      )}
      {...props}
    />
  ),
  ul: ({ className, ...props }) => (
    <ul
      className={cn(
        'aui-md-ul my-2 ml-4 list-disc marker:text-muted-foreground [&>li]:mt-1',
        className
      )}
      {...props}
    />
  ),
  ol: ({ className, ...props }) => (
    <ol
      className={cn(
        'aui-md-ol my-2 ml-4 list-decimal marker:text-muted-foreground [&>li]:mt-1',
        className
      )}
      {...props}
    />
  ),
  hr: ({ className, ...props }) => (
    <hr className={cn('aui-md-hr my-2 border-muted-foreground/20', className)} {...props} />
  ),
  table: ({ className, ...props }) => (
    <table
      className={cn('aui-md-table my-2 w-full border-separate border-spacing-0', className)}
      {...props}
    />
  ),
  th: ({ className, ...props }) => (
    <th
      className={cn(
        'aui-md-th bg-muted px-2 py-1 text-left font-medium first:rounded-tl-lg last:rounded-tr-lg',
        className
      )}
      {...props}
    />
  ),
  td: ({ className, ...props }) => (
    <td
      className={cn(
        'aui-md-td border-muted-foreground/20 border-b border-l px-2 py-1 text-left last:border-r',
        className
      )}
      {...props}
    />
  ),
  tr: ({ className, ...props }) => (
    <tr
      className={cn(
        'aui-md-tr m-0 border-b p-0 first:border-t [&:last-child>td:first-child]:rounded-bl-lg [&:last-child>td:last-child]:rounded-br-lg',
        className
      )}
      {...props}
    />
  ),
  li: ({ className, ...props }) => (
    <li className={cn('aui-md-li leading-normal', className)} {...props} />
  ),
  pre: (props) => <PreWithHeader {...props} />,
  code: function Code({ className, ...props }) {
    const isCodeBlock = useIsMarkdownCodeBlock()
    return (
      <code
        className={cn(
          !isCodeBlock &&
            'aui-md-inline-code rounded-md border border-border/50 bg-muted/50 px-1.5 py-0.5 font-mono text-[0.85em]',
          className
        )}
        {...props}
      />
    )
  }
})

// ── Exports ──────────────────────────────────────────────────────────────────────

const MarkdownTextImpl = (): React.JSX.Element => (
  <MarkdownTextPrimitive
    remarkPlugins={[remarkGfm]}
    rehypePlugins={[[rehypeHighlight, { detect: true, ignoreMissing: true }]]}
    className="aui-md"
    components={markdownComponents}
  />
)

export const MarkdownText = memo(MarkdownTextImpl)
MarkdownText.displayName = 'MarkdownText'
