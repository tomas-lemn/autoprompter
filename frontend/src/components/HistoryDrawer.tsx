const HISTORY_KEY = 'autoprompter_history';
const MAX_ENTRIES = 20;

export interface HistoryEntry {
  session_id: string;
  input_description: string;
  output_description: string;
  mission: string;
  timestamp: number;
  messages: Array<{ role: 'user' | 'agent'; content: string; reasoning?: string }>;
}

export function loadHistory(): HistoryEntry[] {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');
  } catch {
    return [];
  }
}

export function saveHistoryEntry(entry: HistoryEntry): void {
  try {
    const history = loadHistory();
    const updated = [entry, ...history.filter(h => h.session_id !== entry.session_id)];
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

interface HistoryDrawerProps {
  open: boolean;
  onClose: () => void;
}

export default function HistoryDrawer({ open, onClose }: HistoryDrawerProps) {
  if (!open) return null;

  const history = loadHistory();
  const groups = groupByTimePeriod(history);

  return (
    <>
      {/* Backdrop */}
      <div
        class="fixed inset-0 bg-black/40 z-[100]"
        onClick={onClose}
      />

      {/* Drawer panel */}
      <div class="fixed top-0 right-0 h-screen w-[360px] bg-white shadow-2xl z-[101] flex flex-col">
        {/* Header */}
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

        {/* Content */}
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
                    class="w-full text-left p-4 rounded-xl hover:bg-black/5 transition-colors border border-transparent hover:border-outline/10 flex flex-col gap-1 cursor-pointer"
                  >
                    <span class="font-medium text-on-surface text-sm">
                      {truncate(entry.mission || 'Untitled Agent', 50)}
                    </span>
                    <span class="text-xs text-on-surface-variant truncate w-full">
                      Input: {truncate(entry.input_description, 30)} · Output: {truncate(entry.output_description, 30)}
                    </span>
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
