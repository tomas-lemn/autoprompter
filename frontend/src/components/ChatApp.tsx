import { useState, useEffect, useRef } from 'preact/hooks';
import { sendMessage, ApiError } from '../lib/api';
import HistoryDrawer, { loadHistory } from './HistoryDrawer';

interface Message {
  id: number;
  role: 'user' | 'agent';
  content: string;
  reasoning?: string;
}

interface ToastState {
  id: number;
  text: string;
}

function Toast({ toast, onDismiss }: { toast: ToastState; onDismiss: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, 5000);
    return () => clearTimeout(timer);
  }, [toast.id]);

  return (
    <div class="flex items-center justify-between gap-3 bg-error text-white rounded-xl px-4 py-3 text-sm font-medium">
      <span>{toast.text}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        class="text-white/80 hover:text-white flex-shrink-0 bg-transparent border-none cursor-pointer"
      >
        <span class="material-symbols-outlined text-lg">close</span>
      </button>
    </div>
  );
}

export default function ChatApp() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);

  // Session initialization — redirect to / if no session param
  useEffect(() => {
    const session = new URLSearchParams(window.location.search).get('session');
    if (!session) {
      window.location.href = '/';
      return;
    }
    setSessionId(session);
    // Restore messages from localStorage if history entry exists
    try {
      const history = loadHistory();
      const entry = history.find(h => h.session_id === session);
      if (entry?.messages?.length) {
        setMessages(entry.messages.map((m, i) => ({ ...m, id: i })));
      }
    } catch { /* ignore corrupt localStorage */ }
  }, []);

  // Auto-scroll to latest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Guard: redirect is in progress, render nothing
  if (sessionId === null) return null;

  const handleSend = async () => {
    const text = input.trim();
    if (!text || loading || !sessionId) return;
    const userMsg: Message = { id: Date.now(), role: 'user', content: text };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);
    try {
      const res = await sendMessage({ session_id: sessionId, agent_input: text });
      const agentMsg: Message = {
        id: Date.now(),
        role: 'agent',
        content: res.agent_output,
        reasoning: res.reasoning,
      };
      setMessages(prev => [...prev, agentMsg]);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 404) {
          try {
            const entry = loadHistory().find(h => h.session_id === sessionId);
            if (entry) {
              localStorage.setItem('autoprompter_recreate_spec', JSON.stringify({
                input_description: entry.input_description,
                output_description: entry.output_description,
                mission: entry.mission,
              }));
            }
          } catch { /* ignore */ }
          setToast({ id: Date.now(), text: 'Session expired — the server may have restarted' });
          setSessionExpired(true);
        } else if (err.status === 502) {
          setToast({ id: Date.now(), text: 'The AI model is unavailable — try again' });
        } else if (err.status === 504) {
          setToast({ id: Date.now(), text: 'Request timed out — try again' });
        } else {
          setToast({ id: Date.now(), text: err.message });
        }
      } else {
        setToast({ id: Date.now(), text: 'Network error — check your connection' });
      }
    } finally {
      setLoading(false);
    }
  };

  function exportConversation(): void {
    if (!messages.length) return;
    const lines = messages.map(m =>
      `${m.role === 'user' ? 'User' : 'Agent'}: ${m.content}`
    ).join('\n\n');
    const blob = new Blob([lines], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `autoprompter-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div class="flex flex-col h-screen max-w-4xl mx-auto w-full">
      {/* Header */}
      <header class="flex items-center justify-between px-6 py-4 border-b border-outline bg-white sticky top-0 z-10 shadow-sm">
        <div class="flex items-center gap-3">
          <span class="material-symbols-outlined text-primary text-2xl">smart_toy</span>
          <h1 class="text-xl font-bold tracking-tight text-on-surface">autoprompter</h1>
        </div>
        <div class="flex items-center gap-2">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={exportConversation}
              class="px-4 py-2 text-sm font-medium border border-outline rounded-full hover:bg-surface-container transition-colors flex items-center gap-2 text-on-surface cursor-pointer bg-transparent"
            >
              <span class="material-symbols-outlined text-[20px]">download</span>
              Export
            </button>
          )}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            class="px-4 py-2 text-sm font-medium border border-outline rounded-full hover:bg-surface-container transition-colors flex items-center gap-2 text-on-surface cursor-pointer bg-transparent"
          >
            <span class="material-symbols-outlined text-[20px]">history</span>
            History
          </button>
          <a
            href="/"
            class={`px-4 py-2 text-sm font-medium border rounded-full transition-colors flex items-center gap-2 no-underline ${
              sessionExpired
                ? 'border-warning text-warning ring-2 ring-warning/30'
                : 'border-primary text-primary hover:bg-primary/10'
            }`}
          >
            <span class="material-symbols-outlined text-[20px]">add</span>
            New Agent
          </a>
        </div>
      </header>

      {/* Toast */}
      {toast && (
        <div class="px-6 py-3 bg-white border-b border-outline">
          <Toast toast={toast} onDismiss={() => setToast(null)} />
        </div>
      )}

      {/* Recreate agent banner — shown on session expiry */}
      {sessionExpired && (
        <div class="px-6 py-3 bg-warning/10 border-b border-warning/30">
          <button
            type="button"
            onClick={() => { window.location.href = '/'; }}
            class="px-4 py-2 bg-warning text-white border-none rounded-lg text-sm font-semibold cursor-pointer hover:bg-warning/90 transition-colors"
          >
            Recreate agent
          </button>
        </div>
      )}

      {/* Message list */}
      <div class="flex-1 overflow-y-auto px-4 py-6 flex flex-col gap-6 pb-32">
        {messages.map(msg => (
          msg.role === 'user' ? (
            /* User message */
            <div key={msg.id} class="flex items-end gap-3 justify-end w-full">
              <div class="flex flex-col gap-1 items-end max-w-[75%]">
                <span class="text-xs text-on-surface-variant mr-2">You</span>
                <div class="bg-primary text-white px-5 py-3 rounded-xl rounded-br-sm shadow-sm">
                  <p class="m-0 leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                </div>
              </div>
              <div class="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold shrink-0 text-sm">
                U
              </div>
            </div>
          ) : (
            /* Agent message */
            <div key={msg.id} class="flex items-end gap-3 w-full">
              <div class="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center text-on-surface shrink-0 border border-outline">
                <span class="material-symbols-outlined text-[20px]">smart_toy</span>
              </div>
              <div class="flex flex-col gap-1 items-start max-w-[85%]">
                <span class="text-xs text-on-surface-variant ml-2">Agent</span>
                <div class="bg-surface-container text-on-surface px-5 py-3 rounded-xl rounded-bl-sm shadow-sm flex flex-col gap-3 w-full">
                  <p class="m-0 leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                  {msg.reasoning && (
                    <details class="group mt-2 rounded-lg border border-outline/50 bg-white/50">
                      <summary class="flex cursor-pointer items-center justify-between px-4 py-2 text-sm font-medium text-on-surface-variant hover:text-on-surface transition-colors list-none">
                        <span class="flex items-center gap-2">
                          <span class="material-symbols-outlined text-[18px]">psychology</span>
                          Show reasoning
                        </span>
                        <span class="material-symbols-outlined transition-transform duration-200 group-open:rotate-180">expand_more</span>
                      </summary>
                      <div class="px-4 py-3 text-sm text-on-surface-variant border-t border-outline/50 bg-white rounded-b-lg">
                        <p class="m-0 leading-relaxed whitespace-pre-wrap">{msg.reasoning}</p>
                      </div>
                    </details>
                  )}
                </div>
              </div>
            </div>
          )
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Input area */}
      <footer class="sticky bottom-0 bg-white border-t border-outline p-4 z-20">
        <div class="max-w-4xl mx-auto flex items-end gap-3 relative">
          <div class="relative w-full">
            <textarea
              value={input}
              onInput={(e) => setInput((e.target as HTMLTextAreaElement).value)}
              onKeyDown={(e: KeyboardEvent) => {
                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
              }}
              disabled={loading}
              placeholder="Type a message to the agent..."
              rows={3}
              class="w-full bg-surface-container border-none focus:ring-2 focus:ring-primary rounded-xl px-4 py-3 text-on-surface placeholder:text-on-surface-variant/50 resize-none min-h-[80px] font-sans"
            />
            <div class="absolute bottom-2 right-2 flex items-center gap-2">
              <button
                type="button"
                class="p-2 text-on-surface-variant hover:text-primary transition-colors rounded-full hover:bg-white/50 bg-transparent border-none cursor-pointer"
                title="Attach file"
                disabled
              >
                <span class="material-symbols-outlined text-[20px]">attach_file</span>
              </button>
              <button
                type="button"
                onClick={handleSend}
                disabled={loading || !input.trim()}
                class="p-2 bg-primary text-white rounded-full hover:bg-primary/90 transition-colors shadow-sm flex items-center justify-center border-none cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <span class="material-symbols-outlined text-[20px]">send</span>
              </button>
            </div>
          </div>
        </div>
        <div class="text-center mt-2 text-xs text-on-surface-variant/60">
          autoprompter AI can make mistakes. Consider verifying important information.
        </div>
      </footer>

      <HistoryDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </div>
  );
}
