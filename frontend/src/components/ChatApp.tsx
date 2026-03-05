import { useState, useEffect, useRef } from 'preact/hooks';
import { sendMessage, ApiError } from '../lib/api';
import HistoryDrawer, { loadHistory, saveHistoryEntry, type HistoryEntry } from './HistoryDrawer';

interface Message {
  id: number;        // Date.now() — used as key and for scroll targeting
  role: 'user' | 'agent';
  content: string;
  reasoning?: string;
}

interface ToastState {
  id: number;        // Date.now() — allows re-triggering same error text
  text: string;
}

function Toast({ toast, onDismiss }: { toast: ToastState; onDismiss: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, 5000);
    return () => clearTimeout(timer);
  }, [toast.id]);

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.75rem',
        background: '#b91c1c',
        color: '#ffffff',
        borderRadius: '6px',
        padding: '0.75rem 1rem',
        marginBottom: '0',
        fontSize: '0.9rem',
        fontWeight: '500',
      }}
    >
      <span>{toast.text}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        style={{
          background: 'transparent',
          border: 'none',
          color: '#ffffff',
          fontSize: '1.25rem',
          lineHeight: '1',
          cursor: 'pointer',
          padding: '0',
          flexShrink: '0',
          opacity: '0.8',
        }}
      >
        ×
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
  const [model, setModel] = useState<string | null>(null);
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
    // Restore messages and model from localStorage if history entry exists
    try {
      const history = loadHistory();
      const entry = history.find(h => h.session_id === session);
      if (entry?.messages?.length) {
        setMessages(entry.messages.map((m, i) => ({ ...m, id: i })));
      }
      if (entry?.model) {
        setModel(entry.model);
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
      const res = await sendMessage({ session_id: sessionId, agent_input: text, ...(model ? { model } : {}) });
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
                model: entry.model,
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
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100vh',
        maxWidth: '800px',
        margin: '0 auto',
      }}
    >
      {/* Header */}
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '1rem',
          borderBottom: '1px solid #e5e7eb',
          background: '#ffffff',
        }}
      >
        <h1
          style={{
            margin: '0',
            fontSize: '1.25rem',
            fontWeight: '700',
            color: '#111827',
          }}
        >
          autoprompter
        </h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={exportConversation}
              style={{
                background: 'transparent',
                border: '1px solid #d1d5db',
                borderRadius: '6px',
                padding: '0.5rem 0.75rem',
                fontSize: '0.875rem',
                color: '#6b7280',
                cursor: 'pointer',
              }}
            >
              Export
            </button>
          )}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            style={{
              background: 'transparent',
              border: '1px solid #d1d5db',
              borderRadius: '6px',
              padding: '0.5rem 0.75rem',
              fontSize: '0.875rem',
              color: '#6b7280',
              cursor: 'pointer',
            }}
          >
            History
          </button>
          <a
            href="/"
            style={{
              padding: '0.5rem 1rem',
              background: '#f3f4f6',
              color: '#374151',
              borderRadius: '6px',
              textDecoration: 'none',
              fontSize: '0.875rem',
              fontWeight: '600',
              border: '1px solid #d1d5db',
              ...(sessionExpired ? { outline: '2px solid #f59e0b' } : {}),
            }}
          >
            New Agent
          </a>
        </div>
      </header>

      {/* Toast */}
      {toast && (
        <div style={{ padding: '0.75rem 1rem', background: '#ffffff', borderBottom: '1px solid #e5e7eb' }}>
          <Toast toast={toast} onDismiss={() => setToast(null)} />
        </div>
      )}

      {/* Recreate agent banner — shown on session expiry */}
      {sessionExpired && (
        <div style={{ padding: '0.5rem 1rem', background: '#fffbeb', borderBottom: '1px solid #fde68a' }}>
          <button
            type="button"
            onClick={() => { window.location.href = '/'; }}
            style={{
              padding: '0.5rem 1rem',
              background: '#f59e0b',
              color: '#ffffff',
              border: 'none',
              borderRadius: '6px',
              fontSize: '0.875rem',
              fontWeight: '600',
              cursor: 'pointer',
            }}
          >
            Recreate agent
          </button>
        </div>
      )}

      {/* Message list */}
      <div
        style={{
          flex: '1',
          overflowY: 'auto',
          padding: '1rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem',
        }}
      >
        {messages.map(msg => (
          <div
            key={msg.id}
            style={{
              alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
              background: msg.role === 'user' ? '#2563eb' : '#f3f4f6',
              color: msg.role === 'user' ? '#ffffff' : '#111827',
              maxWidth: '70%',
              borderRadius: '12px',
              padding: '0.75rem 1rem',
            }}
          >
            <p style={{ margin: '0', lineHeight: '1.5' }}>{msg.content}</p>
            {msg.reasoning && (
              <details style={{ marginTop: '0.5rem' }}>
                <summary
                  style={{
                    cursor: 'pointer',
                    fontSize: '0.8rem',
                    opacity: '0.75',
                    userSelect: 'none',
                  }}
                >
                  Show reasoning
                </summary>
                <p
                  style={{
                    margin: '0.5rem 0 0',
                    fontSize: '0.85rem',
                    opacity: '0.85',
                    lineHeight: '1.5',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {msg.reasoning}
                </p>
              </details>
            )}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Input area */}
      <div
        style={{
          display: 'flex',
          gap: '0.5rem',
          padding: '1rem',
          borderTop: '1px solid #e5e7eb',
          background: '#ffffff',
          alignItems: 'flex-end',
        }}
      >
        <textarea
          value={input}
          onInput={(e) => setInput((e.target as HTMLTextAreaElement).value)}
          onKeyDown={(e: KeyboardEvent) => {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
          }}
          disabled={loading}
          placeholder="Type your message… (Enter to send, Shift+Enter for newline)"
          rows={3}
          style={{
            flex: '1',
            padding: '0.625rem 0.75rem',
            border: '1px solid #d1d5db',
            borderRadius: '6px',
            fontSize: '0.9rem',
            fontFamily: 'inherit',
            color: '#111827',
            background: loading ? '#f9fafb' : '#ffffff',
            resize: 'vertical',
            boxSizing: 'border-box',
          }}
        />
        <button
          type="button"
          onClick={handleSend}
          disabled={loading || !input.trim()}
          style={{
            padding: '0.625rem 1.25rem',
            background: '#2563eb',
            color: '#ffffff',
            border: 'none',
            borderRadius: '6px',
            fontSize: '0.9rem',
            fontWeight: '600',
            cursor: loading || !input.trim() ? 'not-allowed' : 'pointer',
            opacity: loading || !input.trim() ? '0.55' : '1',
            whiteSpace: 'nowrap',
            alignSelf: 'flex-end',
          }}
        >
          {loading ? '…' : 'Send'}
        </button>
      </div>

      <HistoryDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </div>
  );
}
