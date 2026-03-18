/**
 * App.tsx — Application entry point (replaces Next.js assistant.tsx + page.tsx)
 *
 * Provider hierarchy:
 *   ChatProvider          (context layer over Zustand store)
 *     ChatRuntimeProvider (ExternalStoreRuntime → AssistantRuntimeProvider)
 *       ChatApp           (layout: ThreadHistory sidebar + ThreadChat)
 */

import { ChatProvider } from '@/contexts/ChatContext'
import { ChatRuntimeProvider } from '@/provider'
import { ChatApp } from '@/components/ChatApp'

export const App = () => (
  <ChatProvider>
    <ChatRuntimeProvider>
      <div className="flex h-dvh w-full" style={{ fontFamily: "'Geist', 'Geist Sans', sans-serif" }}>
        <ChatApp />
      </div>
    </ChatRuntimeProvider>
  </ChatProvider>
)
