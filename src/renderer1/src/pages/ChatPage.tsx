/**
 * ChatPage.tsx — Full chatbot page entry point
 *
 * Layout:
 *   ┌─────────────┬───────────────────────────────────────┐
 *   │  Sidebar     │  ThreadChat                          │
 *   │  (history    │  (messages + composer)               │
 *   │   + settings)│                                      │
 *   └─────────────┴───────────────────────────────────────┘
 */

import { ChatProvider } from '@renderer/components/chat/ChatProvider'
import { ThreadSidebar } from '@renderer/components/chat/ThreadSidebar'
import { ThreadChat } from '@renderer/components/chat/ThreadChat'

export default function ChatPage(): React.JSX.Element {
  return (
    <ChatProvider>
      <div className="flex h-full w-full">
        <ThreadSidebar />
        <div className="flex flex-1 flex-col overflow-hidden">
          <ThreadChat />
        </div>
      </div>
    </ChatProvider>
  )
}
