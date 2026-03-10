import { useEffect, useRef, useState } from 'preact/hooks';

import { sendMessage, ApiError } from '../lib/api';
import {
  coerceStructuredValue,
  formatFieldLabel,
  type StructuredValues,
} from '../lib/agent-schema';
import HistoryDrawer, {
  formatStructuredMessageTitle,
  getHistoryEntryLabel,
  loadHistory,
  saveHistoryEntry,
  stringifyHistoryMessageContent,
  type HistoryEntry,
  type HistoryMessage,
} from './HistoryDrawer';

interface Message extends HistoryMessage {
  id: number;
  pending?: boolean;
}

interface ToastState {
  id: number;
  text: string;
}

function Toast({ toast, onDismiss }: { toast: ToastState; onDismiss: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, 5000);
    return () => clearTimeout(timer);
  }, [toast.id, onDismiss]);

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

function createDraftValues(entry: HistoryEntry | null): Record<string, string> {
  if (!entry) return {};
  return Object.fromEntries(entry.input_fields.map(field => [field.name, '']));
}

function renderValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value, null, 2);
}

function createUpdatedHistoryEntry(
  entry: HistoryEntry,
  messages: Message[],
  overrides: Partial<HistoryEntry> = {},
): HistoryEntry {
  const persisted = messages
    .filter(message => !message.pending)
    .map(({ role, content, structured, reasoning }) => ({
      role,
      content,
      structured,
      reasoning,
    }));

  return {
    ...entry,
    ...overrides,
    updated_at: Date.now(),
    messages: persisted,
  };
}

function isPendingAgentName(entry: HistoryEntry): boolean {
  return typeof entry.agent_name === 'string' && entry.agent_name.trim() === '';
}

function PendingAgentName() {
  return (
    <span class="inline-flex items-center gap-3 align-middle">
      <span>Generating agent name</span>
      <span aria-hidden="true" class="pending-dots inline-flex items-center gap-1">
        <span class="w-2.5 h-2.5 rounded-full bg-primary/50 block" />
        <span class="w-2.5 h-2.5 rounded-full bg-primary/60 block" />
        <span class="w-2.5 h-2.5 rounded-full bg-primary/70 block" />
      </span>
    </span>
  );
}

function StructuredCard({
  values,
  accent,
}: {
  values: Record<string, unknown>;
  accent: 'user' | 'agent';
}) {
  return (
    <div class={`rounded-xl px-5 py-4 shadow-sm flex flex-col gap-3 ${
      accent === 'user'
        ? 'bg-primary text-white rounded-br-sm'
        : 'bg-surface-container text-on-surface rounded-bl-sm'
    }`}>
      {Object.entries(values).map(([key, value]) => (
        <div key={key} class="flex flex-col gap-1">
          <span class={`text-xs font-bold uppercase tracking-[0.18em] ${
            accent === 'user' ? 'text-white/70' : 'text-on-surface-variant'
          }`}>
            {formatFieldLabel(key)}
          </span>
          <p class="m-0 whitespace-pre-wrap break-words leading-relaxed">{renderValue(value)}</p>
        </div>
      ))}
    </div>
  );
}

export default function ChatApp() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [historyEntry, setHistoryEntry] = useState<HistoryEntry | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const session = new URLSearchParams(window.location.search).get('session');
    if (!session) {
      window.location.href = '/';
      return;
    }
    setSessionId(session);
    try {
      const history = loadHistory();
      const entry = history.find(h => h.session_id === session) ?? null;
      setHistoryEntry(entry);
      setDraftValues(createDraftValues(entry));
      if (entry?.messages?.length) {
        setMessages(entry.messages.map((message, index) => ({ ...message, id: index })));
      }
    } catch {
      /* ignore corrupt localStorage */
    }
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  if (sessionId === null) return null;

  const persistMessages = (nextMessages: Message[], overrides: Partial<HistoryEntry> = {}) => {
    if (!historyEntry || !sessionId) return;
    const nextEntry = createUpdatedHistoryEntry(historyEntry, nextMessages, overrides);
    setHistoryEntry(nextEntry);
    saveHistoryEntry(nextEntry);
  };

  const setFieldValue = (name: string, value: string) => {
    setDraftValues(prev => ({ ...prev, [name]: value }));
  };

  const isDraftComplete = historyEntry
    ? historyEntry.input_fields.every((field) => {
      const value = draftValues[field.name] ?? '';
      if (field.type === 'boolean') return value === 'true' || value === 'false';
      if (field.type === 'number') return value.trim() !== '' && !Number.isNaN(Number(value));
      return value.trim() !== '';
    })
    : false;

  const handleSend = async () => {
    if (!historyEntry || loading || !sessionId || !isDraftComplete) return;

    const payload = Object.fromEntries(
      historyEntry.input_fields.map(field => [
        field.name,
        coerceStructuredValue(field.type, draftValues[field.name] ?? ''),
      ]),
    ) as StructuredValues;

    const userMsg: Message = {
      id: Date.now(),
      role: 'user',
      structured: payload,
      content: formatStructuredMessageTitle(payload),
    };
    const pendingId = Date.now() + 1;
    const pendingMsg: Message = {
      id: pendingId,
      role: 'agent',
      content: 'Thinking...',
      pending: true,
    };
    setMessages(prev => {
      const nextMessages = [...prev, userMsg, pendingMsg];
      persistMessages(nextMessages);
      return nextMessages;
    });
    setDraftValues(createDraftValues(historyEntry));
    setLoading(true);
    try {
      const res = await sendMessage({ session_id: sessionId, agent_input: payload });
      const agentMsg: Message = {
        id: pendingId,
        role: 'agent',
        structured: res.output,
        content: Object.keys(res.output).length === 1
          ? renderValue(Object.values(res.output)[0])
          : 'Structured response',
        reasoning: res.reasoning,
      };
      setMessages(prev => {
        const nextMessages = prev.map(message => message.id === pendingId ? agentMsg : message);
        persistMessages(nextMessages, res.agent_name ? { agent_name: res.agent_name } : {});
        return nextMessages;
      });
    } catch (err) {
      setMessages(prev => {
        const nextMessages = prev.filter(message => message.id !== pendingId);
        persistMessages(nextMessages);
        return nextMessages;
      });
      if (err instanceof ApiError) {
        if (err.status === 404) {
          try {
            const entry = loadHistory().find(h => h.session_id === sessionId);
            if (entry) {
              localStorage.setItem('autoprompter_recreate_spec', JSON.stringify({
                input_fields: entry.input_fields,
                output_fields: entry.output_fields,
                mission: entry.mission,
              }));
              localStorage.setItem('autoprompter_recreate_notice', 'restored');
            }
          } catch {
            /* ignore */
          }
          setToast({ id: Date.now(), text: 'Session expired — the server may have restarted' });
          setSessionExpired(true);
        } else if (err.status === 502) {
          setToast({ id: Date.now(), text: 'The AI model is unavailable — try again' });
        } else if (err.status === 504) {
          setToast({ id: Date.now(), text: 'Request timed out — try again' });
        } else if (err.status === 422) {
          setToast({ id: Date.now(), text: 'Complete every input field before sending' });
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
    const lines = messages
      .filter(message => !message.pending)
      .map(message => `${message.role === 'user' ? 'User' : 'Agent'}:\n${stringifyHistoryMessageContent(message)}`)
      .join('\n\n');
    const blob = new Blob([lines], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `autoprompter-${Date.now()}.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div class="flex flex-col h-screen max-w-5xl mx-auto w-full">
      <style>{`
        @media (prefers-reduced-motion: no-preference) {
          .pending-dots span {
            animation: pending-dot 1.2s ease-in-out infinite;
          }

          .pending-dots span:nth-child(2) {
            animation-delay: 120ms;
          }

          .pending-dots span:nth-child(3) {
            animation-delay: 240ms;
          }
        }

        @keyframes pending-dot {
          0%, 80%, 100% {
            opacity: 0.3;
            transform: translateY(0);
          }
          40% {
            opacity: 1;
            transform: translateY(-2px);
          }
        }
      `}</style>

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

      {toast && (
        <div class="px-6 py-3 bg-white border-b border-outline">
          <Toast toast={toast} onDismiss={() => setToast(null)} />
        </div>
      )}

      {sessionExpired && (
        <div class="px-6 py-3 bg-warning/10 border-b border-warning/30">
          <p class="m-0 mb-2 text-sm text-on-surface">
            The server session is gone, but your last setup was preserved locally.
          </p>
          <button
            type="button"
            onClick={() => { window.location.href = '/'; }}
            class="px-4 py-2 bg-warning text-white border-none rounded-lg text-sm font-semibold cursor-pointer hover:bg-warning/90 transition-colors"
          >
            Recreate agent
          </button>
        </div>
      )}

      <div class="flex-1 overflow-y-auto px-4 py-6 flex flex-col gap-6 pb-48">
        {messages.length === 0 && historyEntry && (
          <div class="rounded-3xl border border-outline/10 bg-white/80 p-6 shadow-sm">
            <p class="m-0 text-xs font-bold uppercase tracking-[0.24em] text-primary">Agent ready</p>
            {historyEntry.optimization ? (
              <div class="mt-3 inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.18em] text-primary">
                <span class="material-symbols-outlined text-[16px]">auto_awesome</span>
                Optimized with {historyEntry.optimization.example_count} example{historyEntry.optimization.example_count === 1 ? '' : 's'}
              </div>
            ) : null}
            <h2 class="m-0 mt-2 text-2xl font-bold text-on-surface">
              {isPendingAgentName(historyEntry) ? <PendingAgentName /> : getHistoryEntryLabel(historyEntry, 'Your new agent')}
            </h2>
            <p class="m-0 mt-3 text-sm leading-relaxed text-on-surface">
              {historyEntry.mission}
            </p>
            <p class="m-0 mt-3 text-sm leading-relaxed text-on-surface-variant">
              Fill in the structured input form below. This agent expects {historyEntry.input_fields.length} input field{historyEntry.input_fields.length === 1 ? '' : 's'} and returns {historyEntry.output_fields.length} output field{historyEntry.output_fields.length === 1 ? '' : 's'}.
            </p>
            <div class="mt-5 grid gap-4 md:grid-cols-2">
              <div class="rounded-2xl border border-outline/10 bg-surface-container/40 p-4">
                <p class="m-0 text-xs font-bold uppercase tracking-[0.18em] text-on-surface-variant">Input schema</p>
                <p class="m-0 mt-2 text-sm text-on-surface">{historyEntry.input_fields.map(field => `${field.name} (${field.type})`).join(', ')}</p>
              </div>
              <div class="rounded-2xl border border-outline/10 bg-surface-container/40 p-4">
                <p class="m-0 text-xs font-bold uppercase tracking-[0.18em] text-on-surface-variant">Output schema</p>
                <p class="m-0 mt-2 text-sm text-on-surface">{historyEntry.output_fields.map(field => `${field.name} (${field.type})`).join(', ')}</p>
              </div>
            </div>
          </div>
        )}

        {messages.length > 0 && historyEntry && (
          <div class="rounded-2xl border border-outline/10 bg-surface-container/40 px-4 py-3 shadow-sm">
            <p class="m-0 text-[11px] font-bold uppercase tracking-[0.22em] text-primary">Active agent</p>
            <div class="mt-2 flex flex-col gap-1">
              {historyEntry.optimization ? (
                <div class="inline-flex w-fit items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
                  <span class="material-symbols-outlined text-[14px]">auto_awesome</span>
                  Optimized
                </div>
              ) : null}
              <p class="m-0 text-lg font-semibold text-on-surface">
                {isPendingAgentName(historyEntry) ? <PendingAgentName /> : getHistoryEntryLabel(historyEntry, 'Your new agent')}
              </p>
              <p class="m-0 text-sm leading-relaxed text-on-surface-variant">
                {historyEntry.mission}
              </p>
            </div>
          </div>
        )}

        {messages.map(msg => (
          msg.role === 'user' ? (
            <div key={msg.id} class="flex items-end gap-3 justify-end w-full">
              <div class="flex flex-col gap-1 items-end max-w-[80%]">
                <span class="text-xs text-on-surface-variant mr-2">You</span>
                {msg.structured ? (
                  <StructuredCard values={msg.structured} accent="user" />
                ) : (
                  <div class="bg-primary text-white px-5 py-3 rounded-xl rounded-br-sm shadow-sm">
                    <p class="m-0 leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                  </div>
                )}
              </div>
              <div class="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold shrink-0 text-sm">
                U
              </div>
            </div>
          ) : (
            <div key={msg.id} class="flex items-end gap-3 w-full">
              <div class="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center text-on-surface shrink-0 border border-outline">
                <span class="material-symbols-outlined text-[20px]">smart_toy</span>
              </div>
              <div class="flex flex-col gap-1 items-start max-w-[85%]">
                <span class="text-xs text-on-surface-variant ml-2">Agent</span>
                <div class="bg-surface-container text-on-surface px-5 py-3 rounded-xl rounded-bl-sm shadow-sm flex flex-col gap-3 w-full">
                  {msg.pending ? (
                    <div class="flex items-center gap-3 text-on-surface-variant">
                      <div class="pending-dots inline-flex items-center gap-1">
                        <span class="w-2.5 h-2.5 rounded-full bg-primary/50 block" />
                        <span class="w-2.5 h-2.5 rounded-full bg-primary/60 block" />
                        <span class="w-2.5 h-2.5 rounded-full bg-primary/70 block" />
                      </div>
                      <span class="text-sm font-medium">Thinking...</span>
                    </div>
                  ) : msg.structured ? (
                    <StructuredCard values={msg.structured} accent="agent" />
                  ) : (
                    <p class="m-0 leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                  )}
                  {msg.reasoning && !msg.pending && (
                    <details class="group mt-2 rounded-lg border border-outline/50 bg-white/50">
                      <summary
                        class="flex cursor-pointer items-center justify-between px-4 py-2 text-sm font-medium text-on-surface-variant hover:text-on-surface transition-colors list-none"
                        onClick={() => window.setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 120)}
                      >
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

      <footer class="sticky bottom-0 bg-white border-t border-outline p-4 z-20">
        <div class="max-w-5xl mx-auto space-y-4">
          {historyEntry && (
            <div class="grid gap-4 md:grid-cols-2">
              {historyEntry.input_fields.map(field => (
                <label key={field.name} class="flex flex-col gap-2">
                  <span class="text-xs font-bold uppercase tracking-[0.18em] text-on-surface-variant">
                    {field.name} · {field.type}
                  </span>
                  {field.type === 'boolean' ? (
                    <select
                      value={draftValues[field.name] ?? ''}
                      onChange={(event) => setFieldValue(field.name, (event.target as HTMLSelectElement).value)}
                      disabled={loading}
                      class="h-14 rounded-2xl bg-surface-container border border-outline/10 px-4 text-on-surface outline-none focus:border-primary"
                    >
                      <option value="">Select true or false</option>
                      <option value="true">True</option>
                      <option value="false">False</option>
                    </select>
                  ) : (
                    <input
                      type={field.type === 'number' ? 'number' : 'text'}
                      value={draftValues[field.name] ?? ''}
                      onInput={(event) => setFieldValue(field.name, (event.target as HTMLInputElement).value)}
                      disabled={loading}
                      placeholder={field.description}
                      class="h-14 rounded-2xl bg-surface-container border border-outline/10 px-4 text-on-surface outline-none focus:border-primary"
                    />
                  )}
                </label>
              ))}
            </div>
          )}

          <div class="flex items-center justify-between gap-4">
            {historyEntry && (
              <p class="m-0 text-sm text-on-surface-variant">
                Expected output: {historyEntry.output_fields.map(field => `${field.name} (${field.type})`).join(', ')}
              </p>
            )}
            <button
              type="button"
              onClick={handleSend}
              disabled={loading || !isDraftComplete}
              class="min-w-[160px] px-6 py-3 bg-primary text-white rounded-full hover:bg-primary/90 transition-colors shadow-sm flex items-center justify-center gap-2 border-none cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span class="material-symbols-outlined text-[20px]">{loading ? 'hourglass_top' : 'send'}</span>
              <span class="font-semibold">{loading ? 'Sending' : 'Send'}</span>
            </button>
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
