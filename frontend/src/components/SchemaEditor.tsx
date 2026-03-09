import type { AgentField } from '../lib/agent-schema';

interface SchemaEditorProps {
  fields: AgentField[];
  loading?: boolean;
  onChange: (nextFields: AgentField[]) => void;
}

export default function SchemaEditor({ fields, loading = false, onChange }: SchemaEditorProps) {
  const updateField = (index: number, patch: Partial<AgentField>) => {
    onChange(fields.map((field, currentIndex) => (
      currentIndex === index ? { ...field, ...patch } : field
    )));
  };

  const removeField = (index: number) => {
    onChange(fields.filter((_, currentIndex) => currentIndex !== index));
  };

  return (
    <div class="space-y-6">
      <div class="space-y-4">
        {fields.map((field, index) => (
          <div key={index} class="rounded-3xl border border-outline/20 bg-white p-6 shadow-sm">
            <div class="grid gap-4 md:grid-cols-[minmax(0,1fr)_240px_40px] md:items-end">
              <div class="flex flex-col gap-2">
                <label class="text-sm font-bold uppercase tracking-[0.18em] text-on-surface-variant">
                  Field name
                </label>
                <input
                  type="text"
                  value={field.name}
                  onInput={(event) => updateField(index, { name: (event.target as HTMLInputElement).value })}
                  disabled={loading}
                  placeholder="user_query"
                  class="h-16 rounded-2xl border border-outline/20 bg-transparent px-5 text-xl text-on-surface outline-none transition-colors focus:border-primary"
                />
              </div>

              <div class="flex flex-col gap-2">
                <label class="text-sm font-bold uppercase tracking-[0.18em] text-on-surface-variant">
                  Type
                </label>
                <select
                  value={field.type}
                  onChange={(event) => updateField(index, { type: (event.target as HTMLSelectElement).value as AgentField['type'] })}
                  disabled={loading}
                  class="h-16 rounded-2xl border border-outline/20 bg-transparent px-5 text-xl text-on-surface outline-none transition-colors focus:border-primary"
                >
                  <option value="string">String</option>
                  <option value="number">Number</option>
                  <option value="boolean">Boolean</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => removeField(index)}
                disabled={loading}
                class="flex h-12 w-12 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container hover:text-error disabled:opacity-40"
                aria-label={`Delete field ${field.name || index + 1}`}
              >
                <span class="material-symbols-outlined">delete</span>
              </button>
            </div>

            <div class="mt-4 flex flex-col gap-2">
              <label class="text-sm font-bold uppercase tracking-[0.18em] text-on-surface-variant">
                Description
              </label>
              <input
                type="text"
                value={field.description}
                onInput={(event) => updateField(index, { description: (event.target as HTMLInputElement).value })}
                disabled={loading}
                placeholder="Describe what this field means"
                class="h-16 rounded-2xl border border-outline/20 bg-transparent px-5 text-xl text-on-surface outline-none transition-colors focus:border-primary"
              />
            </div>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() => onChange([...fields, { name: '', type: 'string', description: '' }])}
        disabled={loading}
        class="flex w-full items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-outline/20 px-6 py-10 text-xl font-semibold text-on-surface-variant transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-on-surface disabled:opacity-50"
      >
        <span class="material-symbols-outlined">add_circle</span>
        Add another field
      </button>
    </div>
  );
}
