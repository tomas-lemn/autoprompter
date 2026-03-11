import { useEffect, useRef, useState } from 'preact/hooks';

import {
  ApiError,
  createSession,
  fetchSession,
  sendMessage,
  type SessionDetailResponse,
  type SessionMessage,
} from '../lib/api';
import {
  coerceStructuredValue,
  formatFieldLabel,
  type AgentField,
  type StructuredValues,
} from '../lib/agent-schema';

interface DraftMessage extends SessionMessage {
  localId: number;
  pending?: boolean;
}

interface ToastState {
  id: number;
  text: string;
}

function renderValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value, null, 2);
}

function createDraftValues(fields: AgentField[]): Record<string, string> {
  return Object.fromEntries(fields.map((field) => [field.name, '']));
}

function formatSessionName(detail: SessionDetailResponse): string {
  return detail.session_name || 'Untitled session';
}

function formatAgentName(detail: SessionDetailResponse): string {
  return detail.agent.name || 'Untitled agent';
}

function Toast({ toast, onDismiss }: { toast: ToastState; onDismiss: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, 5000);
    return () => window.clearTimeout(timer);
  }, [toast.id, onDismiss]);

  return (
    <div class="rounded-2xl bg-error px-4 py-3 text-sm font-medium text-white shadow-lg">
      <div class="flex items-center justify-between gap-3">
        <span>{toast.text}</span>
        <button type="button" onClick={onDismiss} class="cursor-pointer border-none bg-transparent p-0 text-white">
          <span class="material-symbols-outlined text-lg">close</span>
        </button>
      </div>
    </div>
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
    <div class={`flex flex-col gap-3 rounded-3xl px-5 py-4 shadow-sm ${
      accent === 'user'
        ? 'rounded-br-sm bg-primary text-white'
        : 'rounded-bl-sm bg-white text-on-surface'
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

function renderStructuredInput(
  field: AgentField,
  value: string,
  onChange: (value: string) => void,
  disabled: boolean,
) {
  if (field.type === 'boolean') {
    return (
      <select
        value={value}
        onChange={(event) => onChange((event.target as HTMLSelectElement).value)}
        disabled={disabled}
        class="h-12 rounded-2xl border border-outline/10 bg-white px-4 text-on-surface outline-none focus:border-primary"
      >
        <option value="">Select true or false</option>
        <option value="true">True</option>
        <option value="false">False</option>
      </select>
    );
  }

  return (
    <input
      type={field.type === 'number' ? 'number' : 'text'}
      value={value}
      onInput={(event) => onChange((event.target as HTMLInputElement).value)}
      disabled={disabled}
      placeholder={field.description}
      class="h-12 rounded-2xl border border-outline/10 bg-white px-4 text-on-surface outline-none focus:border-primary"
    />
  );
}

function isDraftComplete(fields: AgentField[], draftValues: Record<string, string>): boolean {
  return fields.every((field) => {
    const value = draftValues[field.name] ?? '';
    if (field.type === 'boolean') return value === 'true' || value === 'false';
    if (field.type === 'number') return value.trim() !== '' && !Number.isNaN(Number(value));
    return value.trim() !== '';
  });
}

export default function ChatApp() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [detail, setDetail] = useState<SessionDetailResponse | null>(null);
  const [messages, setMessages] = useState<DraftMessage[]>([]);
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [loadingPage, setLoadingPage] = useState(true);
  const [sending, setSending] = useState(false);
  const [creatingSession, setCreatingSession] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const currentSessionId = new URLSearchParams(window.location.search).get('session');
    if (!currentSessionId) {
      window.location.href = '/';
      return;
    }

    setSessionId(currentSessionId);
    fetchSession(currentSessionId)
      .then((response) => {
        setDetail(response);
        setMessages(response.messages.map((message, index) => ({ ...message, localId: index + 1 })));
        setDraftValues(createDraftValues(response.agent.input_fields));
      })
      .catch((error: unknown) => {
        const text = error instanceof ApiError ? error.message : 'Unexpected error — please try again';
        setToast({ id: Date.now(), text });
      })
      .finally(() => setLoadingPage(false));
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const setFieldValue = (name: string, value: string) => {
    setDraftValues((prev) => ({ ...prev, [name]: value }));
  };

  const handleNewChat = async () => {
    if (!detail) return;
    setCreatingSession(true);
    try {
      const response = await createSession(detail.agent.id);
      window.location.href = `/chat?session=${response.session_id}`;
    } catch (error) {
      const text = error instanceof ApiError ? error.message : 'Unexpected error — please try again';
      setToast({ id: Date.now(), text });
      setCreatingSession(false);
    }
  };

  const handleSend = async () => {
    if (!detail || !sessionId || sending || !isDraftComplete(detail.agent.input_fields, draftValues)) return;

    const payload = Object.fromEntries(
      detail.agent.input_fields.map((field) => [
        field.name,
        coerceStructuredValue(field.type, draftValues[field.name] ?? ''),
      ]),
    ) as StructuredValues;

    const pendingId = Date.now();
    const nextMessages = [
      ...messages,
      { localId: pendingId, role: 'user' as const, content: payload },
      { localId: pendingId + 1, role: 'assistant' as const, content: {}, pending: true },
    ];

    setMessages(nextMessages);
    setDraftValues(createDraftValues(detail.agent.input_fields));
    setSending(true);

    try {
      const response = await sendMessage({ session_id: sessionId, agent_input: payload });
      setMessages((current) => current.map((message) => (
        message.localId === pendingId + 1
          ? {
            localId: pendingId + 1,
            role: 'assistant',
            content: response.output,
            reasoning: response.reasoning,
          }
          : message
      )));
      setDetail((current) => {
        if (!current) return current;
        return {
          ...current,
          session_name: response.session_name ?? current.session_name,
          agent: {
            ...current.agent,
            name: response.agent_name ?? current.agent.name,
          },
        };
      });
    } catch (error) {
      setMessages((current) => current.filter((message) => message.localId !== pendingId && message.localId !== pendingId + 1));
      const text = error instanceof ApiError ? error.message : 'Unexpected error — please try again';
      setToast({ id: Date.now(), text });
    } finally {
      setSending(false);
    }
  };

  function exportConversation(): void {
    if (!messages.length) return;
    const lines = messages
      .filter((message) => !message.pending)
      .map((message) => `${message.role === 'user' ? 'User' : 'Agent'}:\n${JSON.stringify(message.content, null, 2)}`)
      .join('\n\n');
    const blob = new Blob([lines], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `autoprompter-${Date.now()}.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  if (loadingPage) {
    return <div class="flex min-h-screen items-center justify-center bg-surface-dim text-on-surface-variant">Loading session...</div>;
  }

  if (!detail || !sessionId) {
    return (
      <div class="flex min-h-screen items-center justify-center bg-surface-dim px-6">
        <div class="max-w-md rounded-[28px] bg-white p-8 text-center shadow-sm">
          <p class="m-0 text-2xl font-bold text-on-surface">Session unavailable</p>
          <p class="m-0 mt-3 text-sm text-on-surface-variant">The session could not be loaded from the database.</p>
          <a href="/" class="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-bold text-white no-underline">
            <span class="material-symbols-outlined text-[18px]">arrow_back</span>
            Back to Home
          </a>
        </div>
      </div>
    );
  }

  const readyToSend = isDraftComplete(detail.agent.input_fields, draftValues);

  return (
    <div class="min-h-screen bg-[linear-gradient(180deg,_#eff2f8_0%,_#f9fafc_100%)] text-on-surface">
      <header class="sticky top-0 z-10 border-b border-outline/10 bg-white/90 px-6 py-4 backdrop-blur">
        <div class="mx-auto flex max-w-6xl flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p class="m-0 text-xs font-bold uppercase tracking-[0.24em] text-primary">{formatAgentName(detail)}</p>
            <h1 class="m-0 mt-2 text-2xl font-bold tracking-tight">{formatSessionName(detail)}</h1>
            <p class="m-0 mt-2 max-w-3xl text-sm text-on-surface-variant">{detail.agent.mission}</p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            {detail.agent.optimization ? (
              <span class="rounded-full bg-primary/10 px-3 py-2 text-xs font-bold uppercase tracking-[0.18em] text-primary">
                Optimized with {detail.agent.optimization.example_count} example{detail.agent.optimization.example_count === 1 ? '' : 's'}
              </span>
            ) : null}
            {messages.length > 0 ? (
              <button
                type="button"
                onClick={exportConversation}
                class="rounded-full border border-outline/20 bg-transparent px-4 py-2 text-sm font-medium text-on-surface transition-colors hover:bg-surface-container"
              >
                Export
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleNewChat}
              disabled={creatingSession}
              class="rounded-full border border-primary/20 bg-primary/8 px-4 py-2 text-sm font-bold text-primary transition-colors hover:bg-primary/12 disabled:cursor-not-allowed disabled:opacity-60"
            >
              New Chat
            </button>
            <a href="/" class="rounded-full border border-outline/20 px-4 py-2 text-sm font-medium text-on-surface no-underline transition-colors hover:bg-surface-container">
              Home
            </a>
          </div>
        </div>
      </header>

      <main class="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-6 xl:flex-row">
        <section class="min-w-0 flex-1">
          {toast ? <Toast toast={toast} onDismiss={() => setToast(null)} /> : null}

          {messages.length === 0 ? (
            <div class="rounded-[32px] bg-white p-8 shadow-sm">
              <p class="m-0 text-xs font-bold uppercase tracking-[0.22em] text-primary">New session</p>
              <h2 class="m-0 mt-3 text-3xl font-bold">{formatSessionName(detail)}</h2>
              <p class="m-0 mt-4 text-sm leading-relaxed text-on-surface-variant">
                Fill in the structured form to send the first message. The session title will be generated automatically from that first exchange.
              </p>
            </div>
          ) : null}

          <div class="mt-6 flex flex-col gap-4">
            {messages.map((message) => (
              <div key={message.localId} class={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                {message.pending ? (
                  <div class="rounded-3xl rounded-bl-sm bg-white px-5 py-4 text-sm text-on-surface-variant shadow-sm">Thinking...</div>
                ) : (
                  <div class="max-w-3xl">
                    <StructuredCard values={message.content} accent={message.role === 'user' ? 'user' : 'agent'} />
                    {message.role === 'assistant' && message.reasoning ? (
                      <details class="mt-3 rounded-2xl bg-surface-container/70 px-4 py-3 text-sm text-on-surface-variant">
                        <summary class="cursor-pointer font-semibold text-on-surface">Reasoning</summary>
                        <p class="m-0 mt-3 whitespace-pre-wrap leading-relaxed">{message.reasoning}</p>
                      </details>
                    ) : null}
                  </div>
                )}
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
        </section>

        <aside class="xl:sticky xl:top-24 xl:w-[360px] xl:self-start">
          <div class="rounded-[32px] bg-white p-6 shadow-sm">
            <p class="m-0 text-xs font-bold uppercase tracking-[0.22em] text-primary">Structured input</p>
            <div class="mt-6 grid gap-4">
              {detail.agent.input_fields.map((field) => (
                <label key={field.name} class="flex flex-col gap-2">
                  <span class="text-xs font-bold uppercase tracking-[0.18em] text-on-surface-variant">
                    {field.name} · {field.type}
                  </span>
                  {renderStructuredInput(
                    field,
                    draftValues[field.name] ?? '',
                    (value) => setFieldValue(field.name, value),
                    sending,
                  )}
                </label>
              ))}
            </div>

            <div class="mt-6 rounded-2xl bg-surface-container/70 px-4 py-4 text-sm text-on-surface">
              <p class="m-0 text-xs font-bold uppercase tracking-[0.18em] text-on-surface-variant">Expected output</p>
              <p class="m-0 mt-2">{detail.agent.output_fields.map((field) => `${field.name} (${field.type})`).join(', ')}</p>
            </div>

            <button
              type="button"
              onClick={handleSend}
              disabled={!readyToSend || sending}
              class="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-4 text-sm font-bold text-white transition-colors hover:bg-primary-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span class="material-symbols-outlined text-[18px]">send</span>
              {sending ? 'Sending...' : 'Send Message'}
            </button>
          </div>
        </aside>
      </main>
    </div>
  );
}
