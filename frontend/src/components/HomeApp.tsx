import { useEffect, useState } from 'preact/hooks';

import { ApiError, createSession, fetchHome, type AgentSummary, type HomeResponse, type RecentSessionSummary } from '../lib/api';
import { summarizeSchema } from '../lib/agent-schema';

interface ToastState {
  id: number;
  text: string;
}

function formatRelativeTime(value?: string | null): string {
  if (!value) return 'No activity yet';
  const timestamp = new Date(value).getTime();
  const diff = Math.max(0, Date.now() - timestamp);
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);

  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(timestamp);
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

function AgentCard({
  agent,
  creating,
  onCreateSession,
}: {
  agent: AgentSummary;
  creating: boolean;
  onCreateSession: (agentId: string) => void;
}) {
  return (
    <article class="rounded-[28px] border border-outline/10 bg-white p-6 shadow-sm">
      <div class="flex items-start justify-between gap-4">
        <div>
          <p class="m-0 text-xs font-bold uppercase tracking-[0.22em] text-primary">Shared agent</p>
          <h3 class="m-0 mt-3 text-2xl font-bold text-on-surface">{agent.name || 'Untitled agent'}</h3>
        </div>
        {agent.optimization ? (
          <span class="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.18em] text-primary">
            Optimized
          </span>
        ) : null}
      </div>

      <p class="m-0 mt-4 line-clamp-3 text-sm leading-relaxed text-on-surface-variant">{agent.mission}</p>

      <div class="mt-6 grid gap-3 text-sm text-on-surface md:grid-cols-2">
        <div class="rounded-2xl bg-surface-container/60 px-4 py-3">
          <p class="m-0 text-xs font-bold uppercase tracking-[0.18em] text-on-surface-variant">Input</p>
          <p class="m-0 mt-2">{summarizeSchema(agent.input_fields)}</p>
        </div>
        <div class="rounded-2xl bg-surface-container/60 px-4 py-3">
          <p class="m-0 text-xs font-bold uppercase tracking-[0.18em] text-on-surface-variant">Output</p>
          <p class="m-0 mt-2">{summarizeSchema(agent.output_fields)}</p>
        </div>
      </div>

      <div class="mt-6 flex items-center justify-between gap-4 text-sm text-on-surface-variant">
        <span>{agent.session_count} session{agent.session_count === 1 ? '' : 's'}</span>
        <span>{formatRelativeTime(agent.last_activity_at)}</span>
      </div>

      <button
        type="button"
        disabled={creating}
        onClick={() => onCreateSession(agent.id)}
        class="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-primary-600 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span class="material-symbols-outlined text-[18px]">add_comment</span>
        New Chat
      </button>
    </article>
  );
}

function RecentSessionRow({ session }: { session: RecentSessionSummary }) {
  return (
    <a
      href={`/chat?session=${session.session_id}`}
      class="grid gap-3 rounded-2xl border border-outline/10 bg-white px-5 py-4 text-on-surface no-underline shadow-sm transition-colors hover:border-primary/30 md:grid-cols-[1.5fr,1fr,auto]"
    >
      <div>
        <p class="m-0 text-base font-semibold">{session.session_name || 'Untitled session'}</p>
        <p class="m-0 mt-1 text-sm text-on-surface-variant">{session.agent_name || session.mission}</p>
      </div>
      <div class="text-sm text-on-surface-variant">
        <p class="m-0">{session.message_count} message{session.message_count === 1 ? '' : 's'}</p>
        <p class="m-0 mt-1">{formatRelativeTime(session.last_activity_at)}</p>
      </div>
      <div class="flex items-center justify-end text-primary">
        <span class="material-symbols-outlined">north_east</span>
      </div>
    </a>
  );
}

export default function HomeApp() {
  const [data, setData] = useState<HomeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [creatingFor, setCreatingFor] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    fetchHome()
      .then(setData)
      .catch((error: unknown) => {
        const text = error instanceof ApiError ? error.message : 'Unexpected error — please try again';
        setToast({ id: Date.now(), text });
      })
      .finally(() => setLoading(false));
  }, []);

  const handleCreateSession = async (agentId: string) => {
    setCreatingFor(agentId);
    try {
      const response = await createSession(agentId);
      window.location.href = `/chat?session=${response.session_id}`;
    } catch (error) {
      const text = error instanceof ApiError ? error.message : 'Unexpected error — please try again';
      setToast({ id: Date.now(), text });
      setCreatingFor(null);
    }
  };

  return (
    <div class="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(62,99,221,0.12),_transparent_28%),linear-gradient(180deg,_#f7f8fc_0%,_#eef1f7_100%)] px-6 py-8 text-on-surface md:px-10">
      <div class="mx-auto max-w-6xl">
        <header class="flex flex-col gap-6 rounded-[36px] bg-white/90 p-8 shadow-[0_24px_80px_rgba(15,23,42,0.08)] backdrop-blur md:flex-row md:items-end md:justify-between">
          <div class="max-w-3xl">
            <p class="m-0 text-xs font-bold uppercase tracking-[0.26em] text-primary">Autoprompter</p>
            <h1 class="m-0 mt-4 text-4xl font-bold tracking-tight md:text-5xl">Shared agents, fresh sessions, one place to start.</h1>
            <p class="m-0 mt-4 text-base leading-relaxed text-on-surface-variant md:text-lg">
              Create a new structured agent or jump back into recent sessions. Agents are shared across the workspace and every new chat gets its own persisted thread.
            </p>
          </div>

          <a
            href="/agents/new"
            class="inline-flex items-center justify-center gap-2 rounded-full bg-primary px-6 py-4 text-base font-bold text-white no-underline transition-colors hover:bg-primary-600"
          >
            <span class="material-symbols-outlined text-[20px]">smart_toy</span>
            Create New Agent
          </a>
        </header>

        {toast ? (
          <div class="mt-6">
            <Toast toast={toast} onDismiss={() => setToast(null)} />
          </div>
        ) : null}

        <section class="mt-10">
          <div class="flex items-center justify-between gap-4">
            <div>
              <p class="m-0 text-xs font-bold uppercase tracking-[0.24em] text-primary">Existing agents</p>
              <h2 class="m-0 mt-2 text-3xl font-bold">Workspace roster</h2>
            </div>
          </div>

          {loading ? (
            <div class="mt-6 rounded-[28px] border border-outline/10 bg-white px-6 py-10 text-center text-on-surface-variant shadow-sm">Loading agents...</div>
          ) : data && data.agents.length > 0 ? (
            <div class="mt-6 grid gap-5 lg:grid-cols-2">
              {data.agents.map((agent) => (
                <AgentCard
                  key={agent.id}
                  agent={agent}
                  creating={creatingFor === agent.id}
                  onCreateSession={handleCreateSession}
                />
              ))}
            </div>
          ) : (
            <div class="mt-6 rounded-[28px] border border-dashed border-outline/20 bg-white/70 px-6 py-10 text-center shadow-sm">
              <p class="m-0 text-lg font-semibold text-on-surface">No agents yet</p>
              <p class="m-0 mt-2 text-sm text-on-surface-variant">Create the first shared agent to start new chat sessions from the dashboard.</p>
            </div>
          )}
        </section>

        <section class="mt-12">
          <div>
            <p class="m-0 text-xs font-bold uppercase tracking-[0.24em] text-primary">Recent sessions</p>
            <h2 class="m-0 mt-2 text-3xl font-bold">Latest activity</h2>
          </div>

          {loading ? (
            <div class="mt-6 rounded-[28px] border border-outline/10 bg-white px-6 py-10 text-center text-on-surface-variant shadow-sm">Loading sessions...</div>
          ) : data && data.recent_sessions.length > 0 ? (
            <div class="mt-6 grid gap-4">
              {data.recent_sessions.map((session) => (
                <RecentSessionRow key={session.session_id} session={session} />
              ))}
            </div>
          ) : (
            <div class="mt-6 rounded-[28px] border border-dashed border-outline/20 bg-white/70 px-6 py-10 text-center shadow-sm">
              <p class="m-0 text-lg font-semibold text-on-surface">No recent sessions</p>
              <p class="m-0 mt-2 text-sm text-on-surface-variant">New sessions will appear here as soon as an agent is opened or used.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
