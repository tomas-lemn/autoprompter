import { useEffect, useState } from 'preact/hooks';

import type { OptimizationMetadata } from '../lib/api';
import type { AgentField, StructuredValues } from '../lib/agent-schema';
import { summarizeSchema } from '../lib/agent-schema';

const HISTORY_KEY = 'autoprompter_history';
const MAX_ENTRIES = 20;

export interface HistoryMessage {
  role: 'user' | 'agent';
  content?: string;
  structured?: Record<string, unknown>;
  reasoning?: string;
}

export interface HistoryEntry {
  session_id: string;
  input_fields: AgentField[];
  output_fields: AgentField[];
  mission: string;
  agent_name?: string;
  optimization?: (OptimizationMetadata & { optimized_at: number }) | null;
  timestamp: number;
  updated_at?: number;
  title?: string;
  messages: HistoryMessage[];
  input_description?: string;
  output_description?: string;
}

function createLegacyField(name: string, description: string): AgentField {
  return {
    name,
    type: 'string',
    description: description || 'Legacy field',
  };
}

function normalizeMessage(message: unknown): HistoryMessage | null {
  if (!message || typeof message !== 'object') return null;
  const raw = message as {
    role?: string;
    content?: unknown;
    structured?: unknown;
    reasoning?: unknown;
  };
  if (raw.role !== 'user' && raw.role !== 'agent') return null;

  if (typeof raw.content === 'string') {
    return {
      role: raw.role,
      content: raw.content,
      structured: raw.structured && typeof raw.structured === 'object'
        ? raw.structured as Record<string, unknown>
        : undefined,
      reasoning: typeof raw.reasoning === 'string' ? raw.reasoning : undefined,
    };
  }

  if (raw.content && typeof raw.content === 'object') {
    return {
      role: raw.role,
      structured: raw.content as Record<string, unknown>,
      reasoning: typeof raw.reasoning === 'string' ? raw.reasoning : undefined,
    };
  }

  if (raw.structured && typeof raw.structured === 'object') {
    return {
      role: raw.role,
      structured: raw.structured as Record<string, unknown>,
      reasoning: typeof raw.reasoning === 'string' ? raw.reasoning : undefined,
    };
  }

  return {
    role: raw.role,
    content: '',
    reasoning: typeof raw.reasoning === 'string' ? raw.reasoning : undefined,
  };
}

function normalizeHistoryEntry(entry: Partial<HistoryEntry>): HistoryEntry {
  const inputFields = Array.isArray(entry.input_fields) && entry.input_fields.length > 0
    ? entry.input_fields
    : [createLegacyField('agent_input', entry.input_description ?? 'Legacy input description')];
  const outputFields = Array.isArray(entry.output_fields) && entry.output_fields.length > 0
    ? entry.output_fields
    : [createLegacyField('agent_output', entry.output_description ?? 'Legacy output description')];

  return {
    session_id: entry.session_id ?? '',
    input_fields: inputFields,
    output_fields: outputFields,
    mission: entry.mission ?? '',
    agent_name: Object.prototype.hasOwnProperty.call(entry, 'agent_name')
      ? typeof entry.agent_name === 'string'
        ? entry.agent_name
        : ''
      : undefined,
    optimization: entry.optimization && typeof entry.optimization === 'object'
      ? {
        optimizer: entry.optimization.optimizer === 'MIPROv2' ? 'MIPROv2' : 'MIPROv2',
        example_count: typeof entry.optimization.example_count === 'number' ? entry.optimization.example_count : 0,
        optimized_at: typeof entry.optimization.optimized_at === 'number'
          ? entry.optimization.optimized_at
          : entry.timestamp ?? Date.now(),
      }
      : null,
    timestamp: entry.timestamp ?? Date.now(),
    updated_at: entry.updated_at ?? entry.timestamp ?? Date.now(),
    title: entry.title ?? '',
    messages: Array.isArray(entry.messages)
      ? entry.messages.map(normalizeMessage).filter((message): message is HistoryMessage => message !== null)
      : [],
    input_description: entry.input_description ?? '',
    output_description: entry.output_description ?? '',
  };
}

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.map(normalizeHistoryEntry).filter(entry => entry.session_id) : [];
  } catch {
    return [];
  }
}

export function saveHistoryEntry(entry: HistoryEntry): void {
  try {
    const history = loadHistory();
    const normalizedEntry = normalizeHistoryEntry(entry);
    const updated = [normalizedEntry, ...history.filter(h => h.session_id !== normalizedEntry.session_id)];
    if (updated.length > MAX_ENTRIES) updated.splice(MAX_ENTRIES);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // fail silently in private browsing or when localStorage is unavailable
  }
}

interface HistoryGroup {
  label: string;
  entries: HistoryEntry[];
}

function groupByTimePeriod(entries: HistoryEntry[]): HistoryGroup[] {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const yesterdayStart = new Date(todayStart);
  yesterdayStart.setDate(yesterdayStart.getDate() - 1);
  const weekAgoStart = new Date(todayStart);
  weekAgoStart.setDate(weekAgoStart.getDate() - 7);

  const today: HistoryEntry[] = [];
  const yesterday: HistoryEntry[] = [];
  const prevWeek: HistoryEntry[] = [];
  const older: HistoryEntry[] = [];

  for (const entry of entries) {
    if (entry.timestamp >= todayStart.getTime()) {
      today.push(entry);
    } else if (entry.timestamp >= yesterdayStart.getTime()) {
      yesterday.push(entry);
    } else if (entry.timestamp >= weekAgoStart.getTime()) {
      prevWeek.push(entry);
    } else {
      older.push(entry);
    }
  }

  const groups: HistoryGroup[] = [];
  if (today.length) groups.push({ label: 'Today', entries: today });
  if (yesterday.length) groups.push({ label: 'Yesterday', entries: yesterday });
  if (prevWeek.length) groups.push({ label: 'Previous 7 Days', entries: prevWeek });
  if (older.length) groups.push({ label: 'Older', entries: older });
  return groups;
}

function truncate(text: string, max: number): string {
  return text.length > max ? text.slice(0, max) + '...' : text;
}

export function getHistoryEntryLabel(entry: HistoryEntry, fallback = 'Untitled Agent'): string {
  if (typeof entry.agent_name === 'string') {
    const agentName = entry.agent_name.trim();
    return agentName || 'Generating agent name...';
  }

  return entry.title || entry.mission || fallback;
}

function formatRelativeTime(timestamp: number): string {
  const now = Date.now();
  const diff = Math.max(0, now - timestamp);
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

function formatStructuredPreview(value: Record<string, unknown>): string {
  const firstPair = Object.entries(value)[0];
  if (!firstPair) return 'Structured response';
  return `${firstPair[0]}: ${String(firstPair[1])}`;
}

function getPreview(entry: HistoryEntry): string {
  const lastMessage = entry.messages[entry.messages.length - 1];
  if (!lastMessage) return `Input: ${summarizeSchema(entry.input_fields)} · Output: ${summarizeSchema(entry.output_fields)}`;
  if (lastMessage.content) return lastMessage.content;
  if (lastMessage.structured) return formatStructuredPreview(lastMessage.structured);
  return `Input: ${summarizeSchema(entry.input_fields)} · Output: ${summarizeSchema(entry.output_fields)}`;
}

interface HistoryDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function stringifyHistoryMessageContent(message: HistoryMessage): string {
  if (message.structured) return JSON.stringify(message.structured, null, 2);
  if (message.content) return message.content;
  return '';
}

export function formatStructuredMessageTitle(values: StructuredValues): string {
  const firstPair = Object.entries(values)[0];
  if (!firstPair) return 'Structured input';
  return `${firstPair[0]}: ${String(firstPair[1])}`;
}

export default function HistoryDrawer({ open, onClose }: HistoryDrawerProps) {
  const [shouldRender, setShouldRender] = useState(open);

  useEffect(() => {
    if (open) {
      setShouldRender(true);
      return;
    }

    const timer = window.setTimeout(() => setShouldRender(false), 220);
    return () => window.clearTimeout(timer);
  }, [open]);

  if (!shouldRender) return null;

  const history = loadHistory();
  const groups = groupByTimePeriod(history);

  return (
    <>
      <style>{`
        @media (prefers-reduced-motion: no-preference) {
          .history-backdrop {
            transition: opacity 220ms ease-out;
          }

          .history-panel {
            transition: transform 220ms ease-out, opacity 220ms ease-out;
          }
        }
      `}</style>

      <div
        aria-hidden={!open}
        class={`history-backdrop fixed inset-0 bg-black/40 z-[100] ${open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        onClick={onClose}
      />

      <div
        aria-hidden={!open}
        class={`history-panel fixed top-0 right-0 h-screen w-[360px] max-w-[92vw] bg-white shadow-2xl z-[101] flex flex-col ${open ? 'translate-x-0 opacity-100 pointer-events-auto' : 'translate-x-6 opacity-0 pointer-events-none'}`}
      >
        <div class="p-6 border-b border-outline/10 flex items-center justify-between">
          <h2 class="text-2xl font-bold text-on-surface flex items-center gap-2">
            <span class="material-symbols-outlined">history</span>
            History
          </h2>
          <button
            type="button"
            onClick={onClose}
            class="w-10 h-10 flex items-center justify-center rounded-full hover:bg-black/5 text-on-surface-variant transition-colors"
            aria-label="Close history"
          >
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>

        <div class="flex-1 overflow-y-auto p-4">
          {history.length === 0 ? (
            <p class="text-on-surface-variant text-sm px-4 py-8 text-center">No history yet.</p>
          ) : (
            groups.map(group => (
              <div key={group.label}>
                <div class="px-4 py-3 text-xs font-bold uppercase tracking-wider text-primary mt-2">
                  {group.label}
                </div>
                {group.entries.map(entry => (
                  <button
                    key={entry.session_id}
                    type="button"
                    onClick={() => { window.location.href = '/chat?session=' + entry.session_id; }}
                    class="w-full text-left p-4 rounded-2xl hover:bg-black/5 transition-colors border border-outline/10 hover:border-outline/20 flex flex-col gap-2 cursor-pointer bg-surface/40"
                  >
                    <div class="flex items-start justify-between gap-3">
                      <span class="font-medium text-on-surface text-sm leading-snug">
                        {truncate(getHistoryEntryLabel(entry), 50)}
                      </span>
                      <span class="text-[11px] font-medium text-on-surface-variant whitespace-nowrap">
                        {formatRelativeTime(entry.updated_at ?? entry.timestamp)}
                      </span>
                    </div>
                    <span class="text-xs text-on-surface-variant truncate w-full">
                      {truncate(getPreview(entry), 72)}
                    </span>
                    <div class="flex items-center gap-2 text-[11px] text-on-surface-variant">
                      <span class="inline-flex items-center gap-1 rounded-full bg-primary/8 px-2.5 py-1 text-primary">
                        <span class="material-symbols-outlined text-[14px]">forum</span>
                        {entry.messages.length} messages
                      </span>
                      {entry.optimization ? (
                        <span class="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-primary">
                          <span class="material-symbols-outlined text-[14px]">auto_awesome</span>
                          Optimized
                        </span>
                      ) : null}
                      <span>{truncate(summarizeSchema(entry.output_fields), 28)}</span>
                    </div>
                  </button>
                ))}
              </div>
            ))
          )}
        </div>
      </div>
    </>
  );
}
