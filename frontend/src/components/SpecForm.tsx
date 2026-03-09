import { useEffect, useRef, useState } from 'preact/hooks';

import { createAgent, ApiError, type CreateAgentRequest } from '../lib/api';
import {
  createEmptyField,
  type AgentField,
  summarizeSchema,
  validateFieldList,
} from '../lib/agent-schema';
import HistoryDrawer, {
  getHistoryEntryLabel,
  loadHistory,
  saveHistoryEntry,
  type HistoryEntry,
} from './HistoryDrawer';
import SchemaEditor from './SchemaEditor';

const STEPS = [
  {
    field: 'input_fields' as const,
    kind: 'schema' as const,
    stepLabel: 'STEP 1 OF 3',
    title: 'Create an Agent',
    sidebarTitle: 'Input description',
    sidebarSubtitle: 'Define the source data',
    subtitle: 'Define your agent... Create custom AI agents with input, output, and mission descriptions.',
    fieldLabel: 'INPUT DESCRIPTION',
    helper: 'Define the exact input fields your agent should receive so the model has a stable schema to work from.',
    tip: '"Structured inputs help the agent process data more reliably. Define specific fields and their types to guide the agent\'s understanding."',
  },
  {
    field: 'output_fields' as const,
    kind: 'schema' as const,
    stepLabel: 'STEP 2 OF 3',
    title: 'Shape the final result',
    sidebarTitle: 'Output description',
    sidebarSubtitle: 'Shape the final result',
    subtitle: 'Describe the structured response your agent should return so the result is predictable and easy to use.',
    fieldLabel: 'OUTPUT DESCRIPTION',
    helper: 'Define the exact fields the model should return. Keep the schema as small as possible while still being useful.',
    tip: '"Clear outputs make agents easier to trust. Define the fields you want returned so the result is consistent and reviewable."',
  },
  {
    field: 'mission' as const,
    kind: 'mission' as const,
    stepLabel: 'STEP 3 OF 3',
    title: 'Set the core objective',
    sidebarTitle: 'Mission',
    sidebarSubtitle: 'Set the core objective',
    subtitle: 'Define the core goal and behavior of the agent to ensure it aligns with your expectations.',
    fieldLabel: 'MISSION',
    placeholder: 'Define the core goal and behavior of the agent',
    hint: 'Press Enter to create',
    helper: 'Use the mission to define tone, decision rules, and what “good” looks like for the final answer.',
    tip: '"A great agent starts with a clear mission. Think about what you want your agent to achieve and how it should behave."',
  },
];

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
    <div class="flex items-center justify-between gap-3 bg-error text-white rounded-xl px-4 py-3 text-sm font-medium mb-4">
      <span>{toast.text}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        class="text-white/80 hover:text-white text-xl leading-none flex-shrink-0 bg-transparent border-none cursor-pointer"
      >
        <span class="material-symbols-outlined text-lg">close</span>
      </button>
    </div>
  );
}

function normalizeRestoredFields(rawFields: unknown, fallbackName: string, fallbackDescription = ''): AgentField[] {
  if (Array.isArray(rawFields) && rawFields.length > 0) {
    return rawFields.map((field) => {
      const record = field as Partial<AgentField>;
      return {
        name: record.name ?? '',
        type: record.type === 'number' || record.type === 'boolean' ? record.type : 'string',
        description: record.description ?? '',
      };
    });
  }

  return [createEmptyField()].map((field) => ({
    ...field,
    name: fallbackName,
    description: fallbackDescription,
  }));
}

export default function SpecForm() {
  const [fields, setFields] = useState<CreateAgentRequest>({
    input_fields: [createEmptyField()],
    output_fields: [createEmptyField()],
    mission: '',
  });
  const [step, setStep] = useState(0);
  const [fieldError, setFieldError] = useState('');
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [recreatedNotice, setRecreatedNotice] = useState('');
  const [recentEntry, setRecentEntry] = useState<HistoryEntry | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('autoprompter_recreate_spec');
      if (raw) {
        const spec = JSON.parse(raw) as Partial<CreateAgentRequest> & {
          input_description?: string;
          output_description?: string;
        };
        setFields({
          input_fields: normalizeRestoredFields(spec.input_fields, 'agent_input', spec.input_description),
          output_fields: normalizeRestoredFields(spec.output_fields, 'agent_output', spec.output_description),
          mission: spec.mission ?? '',
        });
        localStorage.removeItem('autoprompter_recreate_spec');
      }
      const notice = localStorage.getItem('autoprompter_recreate_notice');
      if (notice) {
        setRecreatedNotice(notice);
        localStorage.removeItem('autoprompter_recreate_notice');
      }
    } catch {
      /* ignore corrupt data */
    }
  }, []);

  useEffect(() => {
    try {
      const [latest] = loadHistory();
      setRecentEntry(latest ?? null);
    } catch {
      setRecentEntry(null);
    }
  }, []);

  useEffect(() => {
    if (STEPS[step].kind === 'mission') {
      textareaRef.current?.focus();
    }
  }, [step]);

  const currentStep = STEPS[step];

  const setSchemaFields = (key: 'input_fields' | 'output_fields', nextFields: AgentField[]) => {
    setFields(prev => ({ ...prev, [key]: nextFields }));
  };

  const validateCurrentStep = (): boolean => {
    if (currentStep.kind === 'schema') {
      const error = validateFieldList(fields[currentStep.field], currentStep.fieldLabel);
      setFieldError(error);
      return !error;
    }

    if (!fields.mission.trim()) {
      setFieldError('Mission is required');
      return false;
    }

    setFieldError('');
    return true;
  };

  const validateAllFields = (): boolean => {
    const inputError = validateFieldList(fields.input_fields, 'Input');
    if (inputError) {
      setStep(0);
      setFieldError(inputError);
      return false;
    }

    const outputError = validateFieldList(fields.output_fields, 'Output');
    if (outputError) {
      setStep(1);
      setFieldError(outputError);
      return false;
    }

    if (!fields.mission.trim()) {
      setStep(2);
      setFieldError('Mission is required');
      return false;
    }

    setFieldError('');
    return true;
  };

  const advanceStep = () => {
    if (!validateCurrentStep()) return;
    if (step < 2) {
      setStep(step + 1);
    } else {
      void handleSubmit();
    }
  };

  const handleSubmit = async () => {
    if (!validateAllFields()) return;
    setLoading(true);
    try {
      const payload: CreateAgentRequest = {
        input_fields: fields.input_fields.map(field => ({
          name: field.name.trim(),
          type: field.type,
          description: field.description.trim(),
        })),
        output_fields: fields.output_fields.map(field => ({
          name: field.name.trim(),
          type: field.type,
          description: field.description.trim(),
        })),
        mission: fields.mission.trim(),
      };
      const { session_id } = await createAgent(payload);
      saveHistoryEntry({
        session_id,
        input_fields: payload.input_fields,
        output_fields: payload.output_fields,
        mission: payload.mission,
        agent_name: '',
        timestamp: Date.now(),
        updated_at: Date.now(),
        messages: [],
      } satisfies HistoryEntry);
      window.setTimeout(() => {
        window.location.href = `/chat?session=${session_id}`;
      }, 220);
    } catch (err) {
      const text = err instanceof ApiError ? err.message : 'Unexpected error — please try again';
      setToast({ id: Date.now(), text });
      setLoading(false);
      return;
    }
  };

  return (
    <div class="flex flex-col md:flex-row h-screen overflow-hidden">
      <style>{`
        @media (prefers-reduced-motion: no-preference) {
          .step-panel-enter {
            animation: step-panel-enter 220ms ease-out;
          }

          .step-indicator {
            transition: transform 220ms ease-out, background-color 220ms ease-out, border-color 220ms ease-out, color 220ms ease-out, opacity 220ms ease-out;
          }

          .error-badge {
            animation: error-badge-enter 180ms ease-out;
          }

          .resume-card {
            transition: transform 220ms ease-out, box-shadow 220ms ease-out, border-color 220ms ease-out;
          }

          .resume-card:hover {
            transform: translateY(-1px);
          }
        }

        @keyframes step-panel-enter {
          from {
            opacity: 0;
            transform: translateY(10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes error-badge-enter {
          from {
            opacity: 0;
            transform: translateY(-4px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>

      <aside class="hidden md:flex w-[400px] bg-primary text-white p-8 md:p-12 flex-col justify-between shrink-0 h-screen overflow-y-auto">
        <div>
          <div class="flex items-center gap-3 mb-16">
            <div class="bg-white/20 p-2 rounded-xl">
              <span class="material-symbols-outlined text-3xl">smart_toy</span>
            </div>
            <h1 class="text-2xl font-bold tracking-tight">autoprompter</h1>
          </div>

          <div class="flex flex-col gap-10">
            {STEPS.map((stepConfig, index) => (
              <div
                key={index}
                class={`flex items-start gap-4 ${index !== step && index >= step ? 'opacity-50' : ''}`}
              >
                <div class="flex flex-col items-center">
                  <div
                    class={`step-indicator w-8 h-8 rounded-full border-2 flex items-center justify-center text-sm font-bold ${
                      index < step
                        ? 'border-white/50 text-white'
                        : index === step
                          ? 'bg-white text-primary border-white'
                          : 'border-white/50 text-white/70'
                    }`}
                  >
                    {index < step ? (
                      <span class="material-symbols-outlined text-[16px]">check</span>
                    ) : (
                      index + 1
                    )}
                  </div>
                  {index < 2 && (
                    <div class={`w-0.5 h-12 my-2 ${index < step ? 'bg-white/50' : 'bg-white/30'}`} />
                  )}
                </div>
                <div>
                  <h3 class="font-medium text-lg leading-tight">{stepConfig.sidebarTitle}</h3>
                  <p class="text-white/60 text-sm mt-1">{stepConfig.sidebarSubtitle}</p>
                </div>
              </div>
            ))}
          </div>

          <div class="mt-20 p-6 bg-white/10 rounded-2xl border border-white/10">
            <span class="material-symbols-outlined text-4xl mb-4 opacity-80">psychology_alt</span>
            <p class="text-sm italic leading-relaxed text-white/80">
              {currentStep.tip}
            </p>
          </div>
        </div>

        <div class="mt-12 pt-8 border-t border-white/20">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            class="flex items-center gap-3 w-full px-6 py-4 rounded-xl bg-white/10 hover:bg-white/20 transition-all text-white font-medium cursor-pointer border-none"
          >
            <span class="material-symbols-outlined">history</span>
            History
          </button>
        </div>
      </aside>

      <main class="flex-1 bg-white flex items-center justify-center p-8 md:p-24 overflow-y-auto h-screen">
        <div class="w-full max-w-4xl">
          {recentEntry && (
            <button
              type="button"
              onClick={() => { window.location.href = `/chat?session=${recentEntry.session_id}`; }}
              class="resume-card mb-6 w-full rounded-2xl border border-outline/10 bg-surface-container/40 px-5 py-4 text-left shadow-sm cursor-pointer"
            >
              <div class="flex items-center justify-between gap-4">
                <div>
                  <p class="m-0 text-xs font-bold uppercase tracking-[0.24em] text-primary">Resume recent agent</p>
                  <p class="m-0 mt-1 text-base font-semibold text-on-surface">
                    {getHistoryEntryLabel(recentEntry, 'Untitled agent')}
                  </p>
                  <p class="m-0 mt-1 text-sm text-on-surface-variant">
                    {recentEntry.messages.length > 0
                      ? `Continue where you left off with ${recentEntry.messages.length} saved messages.`
                      : `Reopen the most recent agent configured for ${summarizeSchema(recentEntry.output_fields)}.`}
                  </p>
                </div>
                <span class="material-symbols-outlined text-primary text-2xl">north_east</span>
              </div>
            </button>
          )}

          {recreatedNotice && (
            <div class="mb-4 rounded-2xl border border-warning/30 bg-warning/10 px-5 py-4 text-sm text-on-surface">
              <p class="m-0 font-semibold">Previous session expired.</p>
              <p class="m-0 mt-1 text-on-surface-variant">
                Your last agent schema was restored here so you can recreate it without starting over.
              </p>
            </div>
          )}

          {toast !== null && (
            <Toast toast={toast} onDismiss={() => setToast(null)} />
          )}

          <div key={currentStep.field} class="step-panel-enter space-y-12">
            <div class="mb-12">
              <span class="text-primary font-bold tracking-widest uppercase text-xs">
                {currentStep.stepLabel}
              </span>
              <h2 class="text-on-surface text-4xl md:text-5xl font-bold mt-2">
                {currentStep.title}
              </h2>
              <p class="text-on-surface-variant text-lg mt-4 max-w-2xl">
                {currentStep.subtitle}
              </p>
            </div>

            <div class="space-y-12">
              <div class="flex flex-col gap-4">
                <label class="text-sm font-bold text-on-surface uppercase tracking-widest">
                  {currentStep.fieldLabel}
                </label>
                <p class="m-0 text-sm text-on-surface-variant max-w-2xl">
                  {currentStep.helper}
                </p>

                {currentStep.kind === 'schema' ? (
                  <SchemaEditor
                    fields={fields[currentStep.field]}
                    loading={loading}
                    onChange={(nextFields) => {
                      setFieldError('');
                      setSchemaFields(currentStep.field, nextFields);
                    }}
                  />
                ) : (
                  <div class="relative group">
                    <textarea
                      ref={textareaRef}
                      class={`w-full min-h-[300px] text-xl font-light rounded-3xl border-2 bg-transparent px-8 py-8 text-on-surface placeholder:text-on-surface-variant/30 focus:border-primary focus:ring-4 focus:ring-primary/10 transition-all resize-none shadow-sm hover:border-primary/50 ${fieldError ? 'border-error/50 ring-4 ring-error/10' : 'border-outline/20'}`}
                      value={fields.mission}
                      onInput={(event) => {
                        setFieldError('');
                        setFields(prev => ({
                          ...prev,
                          mission: (event.target as HTMLTextAreaElement).value,
                        }));
                      }}
                      onKeyDown={(event: KeyboardEvent) => {
                        if (event.key === 'Enter' && !event.shiftKey) {
                          event.preventDefault();
                          advanceStep();
                        }
                      }}
                      placeholder={currentStep.placeholder}
                      disabled={loading}
                    />
                    <div class="absolute bottom-6 right-8 text-on-surface-variant/40 text-sm">
                      {currentStep.hint}
                    </div>
                  </div>
                )}

                {fieldError && (
                  <p class="error-badge inline-flex w-fit items-center gap-2 rounded-full bg-error/10 px-3 py-2 text-sm text-error font-medium">
                    <span class="material-symbols-outlined text-base">error</span>
                    {fieldError}
                  </p>
                )}
              </div>

              <div class="flex items-center justify-between">
                <div class="flex gap-4">
                  {step > 0 ? (
                    <button
                      type="button"
                      onClick={() => { setFieldError(''); setStep(step - 1); }}
                      class="flex items-center justify-center w-14 h-14 rounded-full border border-outline/30 text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer bg-transparent"
                      disabled={loading}
                    >
                      <span class="material-symbols-outlined">arrow_back</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      class="flex items-center justify-center w-14 h-14 rounded-full border border-outline/30 text-outline cursor-not-allowed opacity-50 bg-transparent"
                      disabled
                    >
                      <span class="material-symbols-outlined">arrow_back</span>
                    </button>
                  )}
                </div>

                {step < 2 ? (
                  <button
                    type="button"
                    onClick={advanceStep}
                    class="bg-primary hover:bg-primary-600 text-white px-10 py-5 rounded-full text-lg font-bold tracking-wide transition-all shadow-xl hover:shadow-primary/30 flex items-center gap-3 cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
                    disabled={loading}
                  >
                    Continue
                    <span class="material-symbols-outlined">arrow_forward</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSubmit}
                    class={`bg-primary hover:bg-primary-600 text-white px-10 py-5 rounded-full text-lg font-bold tracking-wide transition-all shadow-xl hover:shadow-primary/30 flex items-center gap-3 cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed ${loading ? 'scale-[0.99]' : ''}`}
                    disabled={loading}
                  >
                    {loading ? 'Creating your agent...' : 'Create Agent'}
                    {!loading && <span class="material-symbols-outlined">rocket_launch</span>}
                  </button>
                )}
              </div>

              {step < 2 && (
                <div class="pt-8 border-t border-outline/10 flex justify-center">
                  <button
                    type="button"
                    onClick={handleSubmit}
                    class="text-on-surface-variant/70 font-medium flex items-center gap-2 hover:text-primary transition-colors cursor-pointer bg-transparent border-none"
                    disabled={loading}
                  >
                    Quick Finish
                    <span class="material-symbols-outlined text-sm">rocket_launch</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      <div class="md:hidden fixed bottom-4 left-4 right-4 z-10">
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          class="flex items-center justify-center gap-2 w-full px-4 py-3 rounded-xl bg-primary text-white font-medium cursor-pointer border-none shadow-lg"
        >
          <span class="material-symbols-outlined">history</span>
          History
        </button>
      </div>

      <HistoryDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </div>
  );
}
