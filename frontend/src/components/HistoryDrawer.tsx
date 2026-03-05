const HISTORY_KEY = 'autoprompter_history';
const MAX_ENTRIES = 20;

export interface HistoryEntry {
  session_id: string;
  input_description: string;
  output_description: string;
  mission: string;
  model?: string;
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

interface HistoryDrawerProps {
  open: boolean;
  onClose: () => void;
}

export default function HistoryDrawer({ open, onClose }: HistoryDrawerProps) {
  if (!open) return null;

  const history = loadHistory();

  return (
    <>
      <div
        style={{
          position: 'fixed',
          inset: '0',
          background: 'rgba(0,0,0,0.3)',
          zIndex: 100,
        }}
        onClick={onClose}
      />
      <div
        style={{
          position: 'fixed',
          top: '0',
          right: '0',
          width: '300px',
          height: '100vh',
          background: '#ffffff',
          boxShadow: '-2px 0 8px rgba(0,0,0,0.15)',
          zIndex: 101,
          overflowY: 'auto',
          padding: '1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#111827' }}>History</h2>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#6b7280',
              fontSize: '1.25rem',
              lineHeight: 1,
              cursor: 'pointer',
              padding: 0,
              opacity: 0.8,
            }}
            aria-label="Close history"
          >
            ×
          </button>
        </div>
        {history.length === 0 ? (
          <p style={{ color: '#6b7280', fontSize: '0.9rem' }}>No history yet.</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {history.map(entry => (
              <li
                key={entry.session_id}
                onClick={() => { window.location.href = '/chat?session=' + entry.session_id; }}
                style={{
                  cursor: 'pointer',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '4px',
                  fontSize: '0.875rem',
                  color: '#374151',
                  borderBottom: '1px solid #f3f4f6',
                }}
              >
                {new Date(entry.timestamp).toLocaleString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
