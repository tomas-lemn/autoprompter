import { useState, useEffect } from 'preact/hooks';
import { createAgent, ApiError, type CreateAgentRequest } from '../lib/api';
import HistoryDrawer, { saveHistoryEntry, type HistoryEntry } from './HistoryDrawer';

const MODELS = [
  { value: 'openrouter/google/gemini-2.0-flash-lite:free', label: 'Gemini 2.0 Flash Lite (free)' },
  { value: 'openrouter/google/gemini-2.0-flash-exp:free', label: 'Gemini 2.0 Flash Exp (free)' },
  { value: 'openrouter/meta-llama/llama-3.2-3b-instruct:free', label: 'Llama 3.2 3B (free)' },
  { value: 'openrouter/qwen/qwen-2.5-7b-instruct:free', label: 'Qwen 2.5 7B (free)' },
  { value: 'openrouter/anthropic/claude-3-haiku', label: 'Claude 3 Haiku' },
] as const;
const DEFAULT_MODEL_SLUG = 'openrouter/google/gemini-2.0-flash-lite:free';

interface FieldErrors {
  input_description?: string;
  output_description?: string;
  mission?: string;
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
    <div class="toast">
      <span>{toast.text}</span>
      <button type="button" onClick={onDismiss} aria-label="Dismiss">×</button>
    </div>
  );
}

export default function SpecForm() {
  const [fields, setFields] = useState<CreateAgentRequest>({
    input_description: '',
    output_description: '',
    mission: '',
  });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [model, setModel] = useState<string>(DEFAULT_MODEL_SLUG);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('autoprompter_recreate_spec');
      if (raw) {
        const spec = JSON.parse(raw);
        setFields(prev => ({ ...prev, ...spec }));
        if (spec.model) setModel(spec.model);
        localStorage.removeItem('autoprompter_recreate_spec');
      }
    } catch { /* ignore corrupt data */ }
  }, []);

  const handleChange = (field: keyof CreateAgentRequest) => (e: Event) => {
    const value = (e.target as HTMLTextAreaElement).value;
    setFields((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    const newErrors: FieldErrors = {};
    if (!fields.input_description.trim()) newErrors.input_description = 'This field is required';
    if (!fields.output_description.trim()) newErrors.output_description = 'This field is required';
    if (!fields.mission.trim()) newErrors.mission = 'This field is required';
    if (Object.keys(newErrors).length > 0) {
      setFieldErrors(newErrors);
      return;
    }
    setFieldErrors({});
    setLoading(true);
    try {
      const { session_id } = await createAgent({ ...fields, model });
      saveHistoryEntry({
        session_id,
        input_description: fields.input_description,
        output_description: fields.output_description,
        mission: fields.mission,
        model,
        timestamp: Date.now(),
        messages: [],
      } satisfies HistoryEntry);
      window.location.href = `/chat?session=${session_id}`;
    } catch (err) {
      const text = err instanceof ApiError ? err.message : 'Unexpected error — please try again';
      setToast({ id: Date.now(), text });
      setLoading(false);
    }
  };

  return (
    <div class="spec-form-wrapper">
      {toast !== null && (
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      )}
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '0.5rem' }}>
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          style={{
            background: 'transparent',
            border: '1px solid #d1d5db',
            borderRadius: '6px',
            padding: '0.375rem 0.75rem',
            fontSize: '0.8rem',
            color: '#6b7280',
            cursor: 'pointer',
          }}
        >
          History
        </button>
      </div>
      <h1 class="form-title">Create an Agent</h1>
      <p class="form-subtitle">Define your agent's input, output, and mission to get started.</p>
      <form onSubmit={handleSubmit} noValidate>
        <div class="field-group">
          <label for="input_description">Input description</label>
          <textarea
            id="input_description"
            name="input_description"
            rows={4}
            placeholder='e.g. A math question, like "What is 15% of 80?"'
            value={fields.input_description}
            onInput={handleChange('input_description')}
            disabled={loading}
          />
          {fieldErrors.input_description && (
            <span class="field-error">{fieldErrors.input_description}</span>
          )}
        </div>

        <div class="field-group">
          <label for="output_description">Output description</label>
          <textarea
            id="output_description"
            name="output_description"
            rows={4}
            placeholder="e.g. A numeric answer with a brief explanation"
            value={fields.output_description}
            onInput={handleChange('output_description')}
            disabled={loading}
          />
          {fieldErrors.output_description && (
            <span class="field-error">{fieldErrors.output_description}</span>
          )}
        </div>

        <div class="field-group">
          <label for="mission">Mission</label>
          <textarea
            id="mission"
            name="mission"
            rows={4}
            placeholder="e.g. You are a patient math tutor. Show your working."
            value={fields.mission}
            onInput={handleChange('mission')}
            disabled={loading}
          />
          {fieldErrors.mission && (
            <span class="field-error">{fieldErrors.mission}</span>
          )}
        </div>

        <div class="field-group">
          <label for="model">Model</label>
          <select
            id="model"
            value={model}
            onChange={(e) => setModel((e.target as HTMLSelectElement).value)}
            disabled={loading}
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: '0.625rem 0.75rem',
              border: '1px solid #d1d5db',
              borderRadius: '6px',
              fontSize: '0.9rem',
              fontFamily: 'inherit',
              color: '#111827',
              background: '#f9fafb',
            }}
          >
            {MODELS.map(m => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
        </div>

        <button type="submit" class="submit-btn" disabled={loading}>
          {loading ? 'Creating\u2026' : 'Create Agent'}
        </button>
      </form>

      <HistoryDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />

      <style>{`
        .spec-form-wrapper {
          background: #ffffff;
          border-radius: 8px;
          padding: 2rem;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
        }

        .form-title {
          font-size: 1.5rem;
          font-weight: 700;
          margin: 0 0 0.25rem 0;
          color: #111827;
        }

        .form-subtitle {
          font-size: 0.9rem;
          color: #6b7280;
          margin: 0 0 1.5rem 0;
        }

        form {
          display: flex;
          flex-direction: column;
          gap: 1.25rem;
        }

        .field-group {
          display: flex;
          flex-direction: column;
          gap: 0.375rem;
        }

        label {
          font-size: 0.875rem;
          font-weight: 600;
          color: #374151;
        }

        textarea {
          width: 100%;
          box-sizing: border-box;
          padding: 0.625rem 0.75rem;
          border: 1px solid #d1d5db;
          border-radius: 6px;
          font-size: 0.9rem;
          font-family: inherit;
          color: #111827;
          background: #f9fafb;
          resize: vertical;
          transition: border-color 0.15s, box-shadow 0.15s;
        }

        textarea:focus {
          outline: none;
          border-color: #6366f1;
          box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.15);
          background: #ffffff;
        }

        textarea:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .field-error {
          font-size: 0.8rem;
          color: #dc2626;
          font-weight: 500;
        }

        .submit-btn {
          align-self: flex-start;
          padding: 0.625rem 1.5rem;
          background: #4f46e5;
          color: #ffffff;
          border: none;
          border-radius: 6px;
          font-size: 0.9rem;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.15s, opacity 0.15s;
        }

        .submit-btn:hover:not(:disabled) {
          background: #4338ca;
        }

        .submit-btn:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }

        .toast {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.75rem;
          background: #b91c1c;
          color: #ffffff;
          border-radius: 6px;
          padding: 0.75rem 1rem;
          margin-bottom: 1.25rem;
          font-size: 0.9rem;
          font-weight: 500;
        }

        .toast button {
          background: transparent;
          border: none;
          color: #ffffff;
          font-size: 1.25rem;
          line-height: 1;
          cursor: pointer;
          padding: 0;
          flex-shrink: 0;
          opacity: 0.8;
        }

        .toast button:hover {
          opacity: 1;
        }
      `}</style>
    </div>
  );
}
