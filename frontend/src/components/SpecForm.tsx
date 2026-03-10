import { useEffect, useRef, useState } from 'preact/hooks';

import {
  createAgent,
  optimizeAgent,
  ApiError,
  type CreateAgentRequest,
  type OptimizationMetadata,
} from '../lib/api';
import {
  coerceStructuredValue,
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

type DecisionMode = 'chat' | 'optimize' | null;

interface ExampleDraft {
  id: number;
  agent_input: Record<string, string>;
  expected_output: Record<string, string>;
}

interface ToastState {
  id: number;
  text: string;
}

const OPTIMIZATION_PHASES = [
  { label: 'Preparing examples', percent: 28, icon: 'dataset' },
  { label: 'Optimizing instructions', percent: 64, icon: 'auto_awesome' },
  { label: 'Loading optimized agent', percent: 91, icon: 'smart_toy' },
] as const;

const STEPS = [
  {
    field: 'input_fields' as const,
    kind: 'schema' as const,
    stepLabel: 'STEP 1 OF 4',
    title: 'Create an Agent',
    sidebarTitle: 'Input description',
    sidebarSubtitle: 'Define the source data',
    subtitle: 'Define the exact input fields your agent should receive so the model has a stable schema to work from.',
    fieldLabel: 'INPUT DESCRIPTION',
    helper: 'Structured inputs make the agent easier to test, optimize, and trust later in the flow.',
    tip: '"Structured inputs help the agent process data more reliably. Define specific fields and their types to guide the agent\'s understanding."',
  },
  {
    field: 'output_fields' as const,
    kind: 'schema' as const,
    stepLabel: 'STEP 2 OF 4',
    title: 'Shape the final result',
    sidebarTitle: 'Output description',
    sidebarSubtitle: 'Shape the final result',
    subtitle: 'Describe the structured response your agent should return so the result is predictable and easy to review.',
    fieldLabel: 'OUTPUT DESCRIPTION',
    helper: 'Define the smallest useful output schema so examples and chat responses stay consistent.',
    tip: '"Clear outputs make agents easier to trust. Define the fields you want returned so the result is consistent and reviewable."',
  },
  {
    field: 'mission' as const,
    kind: 'mission' as const,
    stepLabel: 'STEP 3 OF 4',
    title: 'Set the core objective',
    sidebarTitle: 'Mission',
    sidebarSubtitle: 'Set the core objective',
    subtitle: 'Define the core goal, decision rules, and quality bar for the agent.',
    fieldLabel: 'MISSION',
    placeholder: 'Define the core goal and behavior of the agent',
    hint: 'Press Enter to continue',
    helper: 'Use the mission to define tone, constraints, and what “good” looks like for the final answer.',
    tip: '"A great agent starts with a clear mission. Think about what you want your agent to achieve and how it should behave."',
  },
  {
    field: 'decision' as const,
    kind: 'decision' as const,
    stepLabel: 'STEP 4 OF 4',
    title: 'How would you like to proceed?',
    sidebarTitle: 'Decision',
    sidebarSubtitle: 'Choose how to launch',
    subtitle: 'Your mission profile is set. Start chatting immediately or refine the agent first with grounded examples.',
    fieldLabel: 'LAUNCH PATH',
    helper: 'Chat now for a quick sanity check, or run optimization to rewrite the agent against a small dataset before chat begins.',
    tip: '"Optimization works best when you can show the agent a few high-quality examples of what good output looks like."',
  },
] as const;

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

function createStructuredDraft(fields: AgentField[]): Record<string, string> {
  return Object.fromEntries(fields.map(field => [field.name, '']));
}

function syncStructuredDraft(
  draft: Record<string, string>,
  fields: AgentField[],
): Record<string, string> {
  return Object.fromEntries(fields.map(field => [field.name, draft[field.name] ?? '']));
}

function createExampleDraft(inputFields: AgentField[], outputFields: AgentField[]): ExampleDraft {
  return {
    id: Date.now() + Math.floor(Math.random() * 1000),
    agent_input: createStructuredDraft(inputFields),
    expected_output: createStructuredDraft(outputFields),
  };
}

function isRawValueComplete(field: AgentField, value: string): boolean {
  if (field.type === 'boolean') return value === 'true' || value === 'false';
  if (field.type === 'number') return value.trim() !== '' && !Number.isNaN(Number(value));
  return value.trim() !== '';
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
        class="h-12 rounded-2xl bg-white border border-outline/10 px-4 text-on-surface outline-none focus:border-primary"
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
      class="h-12 rounded-2xl bg-white border border-outline/10 px-4 text-on-surface outline-none focus:border-primary"
    />
  );
}

function OptimizationLoadingScreen({ phaseIndex }: { phaseIndex: number }) {
  const phase = OPTIMIZATION_PHASES[Math.min(phaseIndex, OPTIMIZATION_PHASES.length - 1)];

  return (
    <div class="min-h-screen bg-surface-dim px-6 py-8 text-on-surface">
      <div class="mx-auto flex max-w-5xl items-center justify-between border-b border-outline/10 pb-6">
        <div class="flex items-center gap-3">
          <div class="rounded-2xl bg-primary/10 p-3 text-primary">
            <span class="material-symbols-outlined text-[28px]">smart_toy</span>
          </div>
          <h1 class="m-0 text-2xl font-bold tracking-tight">autoprompter</h1>
        </div>
      </div>

      <div class="mx-auto mt-20 max-w-3xl text-center">
        <div class="mx-auto flex h-28 w-28 items-center justify-center rounded-[32px] bg-primary/8 text-primary">
          <span class="material-symbols-outlined text-[52px]">{phase.icon}</span>
        </div>
        <h2 class="m-0 mt-10 text-5xl font-bold tracking-tight">Fine-tuning your agent...</h2>
        <p class="m-0 mt-5 text-xl text-on-surface-variant">
          Applying your examples for better performance
        </p>

        <div class="mx-auto mt-14 rounded-[28px] border border-outline/10 bg-white px-8 py-8 shadow-sm">
          <div class="flex items-center justify-between gap-4 text-lg">
            <span class="font-semibold text-primary">{phase.label}</span>
            <span class="text-on-surface-variant">{phase.percent}%</span>
          </div>
          <div class="mt-5 h-4 rounded-full bg-surface-container">
            <div
              class="h-full rounded-full bg-primary transition-all duration-700 ease-out"
              style={{ width: `${phase.percent}%` }}
            />
          </div>
          <div class="mt-6 inline-flex items-center gap-2 rounded-full bg-primary/8 px-4 py-2 text-sm font-bold uppercase tracking-[0.18em] text-primary">
            <span class="material-symbols-outlined text-[16px]">bolt</span>
            Processing
          </div>
        </div>

        <div class="mt-10 grid gap-4 md:grid-cols-3">
          {OPTIMIZATION_PHASES.map((item, index) => (
            <div
              key={item.label}
              class={`rounded-3xl border px-5 py-6 text-center ${
                index <= phaseIndex
                  ? 'border-primary/20 bg-primary/8 text-primary'
                  : 'border-outline/10 bg-white text-on-surface-variant'
              }`}
            >
              <span class="material-symbols-outlined text-[28px]">{item.icon}</span>
              <p class="m-0 mt-4 text-xs font-bold uppercase tracking-[0.2em]">{item.label}</p>
            </div>
          ))}
        </div>

        <p class="m-0 mt-16 text-sm text-on-surface-variant">
          We&apos;re wrapping things up. This usually takes less than a minute.
        </p>
      </div>
    </div>
  );
}

export default function SpecForm() {
  const [fields, setFields] = useState<CreateAgentRequest>({
    input_fields: [createEmptyField()],
    output_fields: [createEmptyField()],
    mission: '',
  });
  const [examples, setExamples] = useState<ExampleDraft[]>([]);
  const [step, setStep] = useState(0);
  const [decisionMode, setDecisionMode] = useState<DecisionMode>(null);
  const [fieldError, setFieldError] = useState('');
  const [loading, setLoading] = useState(false);
  const [optimizing, setOptimizing] = useState(false);
  const [optimizationPhase, setOptimizationPhase] = useState(0);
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
    setExamples(prev => prev.map(example => ({
      ...example,
      agent_input: syncStructuredDraft(example.agent_input, fields.input_fields),
      expected_output: syncStructuredDraft(example.expected_output, fields.output_fields),
    })));
  }, [fields.input_fields, fields.output_fields]);

  useEffect(() => {
    if (STEPS[step].kind === 'mission') {
      textareaRef.current?.focus();
    }
  }, [step]);

  useEffect(() => {
    if (!optimizing) return undefined;
    const timer = window.setInterval(() => {
      setOptimizationPhase(prev => Math.min(prev + 1, OPTIMIZATION_PHASES.length - 1));
    }, 900);
    return () => window.clearInterval(timer);
  }, [optimizing]);

  const currentStep = STEPS[step];

  const setSchemaFields = (key: 'input_fields' | 'output_fields', nextFields: AgentField[]) => {
    setFields(prev => ({ ...prev, [key]: nextFields }));
  };

  const buildPayload = (): CreateAgentRequest => ({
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
  });

  const validateCurrentStep = (): boolean => {
    if (currentStep.kind === 'schema') {
      const error = validateFieldList(fields[currentStep.field], currentStep.fieldLabel);
      setFieldError(error);
      return !error;
    }

    if (currentStep.kind === 'mission') {
      if (!fields.mission.trim()) {
        setFieldError('Mission is required');
        return false;
      }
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

  const validateExamples = (): string => {
    if (examples.length === 0) {
      return 'Add at least one complete example before running the optimizer';
    }

    for (let index = 0; index < examples.length; index += 1) {
      const example = examples[index];
      const hasInputGap = fields.input_fields.some(field => !isRawValueComplete(field, example.agent_input[field.name] ?? ''));
      const hasOutputGap = fields.output_fields.some(field => !isRawValueComplete(field, example.expected_output[field.name] ?? ''));
      if (hasInputGap || hasOutputGap) {
        return `Complete every field in example ${index + 1} before running the optimizer`;
      }
    }

    return '';
  };

  const saveSessionAndRedirect = (
    sessionId: string,
    payload: CreateAgentRequest,
    optimization: (OptimizationMetadata & { optimized_at: number }) | null,
  ) => {
    saveHistoryEntry({
      session_id: sessionId,
      input_fields: payload.input_fields,
      output_fields: payload.output_fields,
      mission: payload.mission,
      agent_name: '',
      optimization,
      timestamp: Date.now(),
      updated_at: Date.now(),
      messages: [],
    } satisfies HistoryEntry);
    window.setTimeout(() => {
      window.location.href = `/chat?session=${sessionId}`;
    }, 220);
  };

  const handleChatNow = async () => {
    if (!validateAllFields()) return;
    setLoading(true);
    setFieldError('');

    try {
      const payload = buildPayload();
      const { session_id } = await createAgent(payload);
      saveSessionAndRedirect(session_id, payload, null);
    } catch (err) {
      const text = err instanceof ApiError ? err.message : 'Unexpected error — please try again';
      setToast({ id: Date.now(), text });
      setLoading(false);
    }
  };

  const handleOptimize = async () => {
    if (!validateAllFields()) return;
    const exampleError = validateExamples();
    if (exampleError) {
      setFieldError(exampleError);
      return;
    }

    setLoading(true);
    setOptimizing(true);
    setOptimizationPhase(0);
    setFieldError('');

    try {
      const payload = buildPayload();
      const response = await optimizeAgent({
        ...payload,
        examples: examples.map(example => ({
          agent_input: Object.fromEntries(
            fields.input_fields.map(field => [
              field.name,
              coerceStructuredValue(field.type, example.agent_input[field.name] ?? ''),
            ]),
          ),
          expected_output: Object.fromEntries(
            fields.output_fields.map(field => [
              field.name,
              coerceStructuredValue(field.type, example.expected_output[field.name] ?? ''),
            ]),
          ),
        })),
      });
      saveSessionAndRedirect(response.session_id, payload, {
        ...response.optimization,
        optimized_at: Date.now(),
      });
    } catch (err) {
      const text = err instanceof ApiError ? err.message : 'Unexpected error — please try again';
      setToast({ id: Date.now(), text });
      setLoading(false);
      setOptimizing(false);
      setOptimizationPhase(0);
    }
  };

  const advanceStep = () => {
    if (!validateCurrentStep()) return;
    if (step < STEPS.length - 1) {
      setStep(step + 1);
    }
  };

  const handleQuickFinish = () => {
    if (!validateAllFields()) return;
    setStep(STEPS.length - 1);
  };

  const enterOptimizationMode = () => {
    setDecisionMode('optimize');
    setFieldError('');
    setExamples(prev => prev.length > 0 ? prev : [createExampleDraft(fields.input_fields, fields.output_fields)]);
  };

  if (optimizing) {
    return <OptimizationLoadingScreen phaseIndex={optimizationPhase} />;
  }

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

          .resume-card,
          .decision-card {
            transition: transform 220ms ease-out, box-shadow 220ms ease-out, border-color 220ms ease-out, background-color 220ms ease-out;
          }

          .resume-card:hover,
          .decision-card:hover {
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
                key={stepConfig.field}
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
                  {index < STEPS.length - 1 ? (
                    <div class={`w-0.5 h-12 my-2 ${index < step ? 'bg-white/50' : 'bg-white/30'}`} />
                  ) : null}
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
        <div class="w-full max-w-5xl">
          {recentEntry ? (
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
          ) : null}

          {recreatedNotice ? (
            <div class="mb-4 rounded-2xl border border-warning/30 bg-warning/10 px-5 py-4 text-sm text-on-surface">
              <p class="m-0 font-semibold">Previous session expired.</p>
              <p class="m-0 mt-1 text-on-surface-variant">
                Your last agent schema was restored here so you can recreate it without starting over.
              </p>
            </div>
          ) : null}

          {toast !== null ? (
            <Toast toast={toast} onDismiss={() => setToast(null)} />
          ) : null}

          <div key={currentStep.field} class="step-panel-enter space-y-12">
            <div class="mb-12">
              <span class="text-primary font-bold tracking-widest uppercase text-xs">
                {currentStep.stepLabel}
              </span>
              <h2 class="text-on-surface text-4xl md:text-5xl font-bold mt-2">
                {currentStep.title}
              </h2>
              <p class="text-on-surface-variant text-lg mt-4 max-w-3xl">
                {currentStep.subtitle}
              </p>
            </div>

            <div class="space-y-12">
              <div class="flex flex-col gap-4">
                <label class="text-sm font-bold text-on-surface uppercase tracking-widest">
                  {currentStep.fieldLabel}
                </label>
                <p class="m-0 text-sm text-on-surface-variant max-w-3xl">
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
                ) : null}

                {currentStep.kind === 'mission' ? (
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
                ) : null}

                {currentStep.kind === 'decision' ? (
                  <div class="space-y-8">
                    <div class="grid gap-6 lg:grid-cols-2">
                      <section class="decision-card rounded-[32px] border border-outline/10 bg-white p-8 shadow-sm">
                        <div class="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-surface-container text-on-surface-variant">
                          <span class="material-symbols-outlined text-[40px]">chat_bubble</span>
                        </div>
                        <h3 class="m-0 mt-10 text-center text-3xl font-bold text-on-surface">Chat Now</h3>
                        <p class="m-0 mt-5 text-center text-lg leading-relaxed text-on-surface-variant">
                          Start chatting immediately with your current configuration. Ideal for a quick sanity check before refining further.
                        </p>
                        <button
                          type="button"
                          onClick={handleChatNow}
                          disabled={loading}
                          class="mt-14 flex w-full items-center justify-center gap-3 rounded-2xl bg-surface-container px-6 py-5 text-lg font-bold text-on-surface transition-colors hover:bg-surface-container-high border-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          Start Chat
                          <span class="material-symbols-outlined">arrow_forward</span>
                        </button>
                      </section>

                      <section class={`decision-card rounded-[32px] border p-8 shadow-sm ${
                        decisionMode === 'optimize'
                          ? 'border-primary/40 bg-primary/10'
                          : 'border-primary/20 bg-primary/5'
                      }`}>
                        <div class="mx-auto inline-flex rounded-full bg-primary px-4 py-1 text-xs font-bold uppercase tracking-[0.24em] text-white">
                          Recommended
                        </div>
                        <div class="mx-auto mt-10 flex h-24 w-24 items-center justify-center rounded-full bg-primary/10 text-primary">
                          <span class="material-symbols-outlined text-[40px]">auto_awesome</span>
                        </div>
                        <h3 class="m-0 mt-8 text-center text-3xl font-bold text-on-surface">Optimize Agent</h3>
                        <p class="m-0 mt-5 text-center text-lg leading-relaxed text-on-surface-variant">
                          Fine-tune the agent with real examples to improve accuracy and consistency before the first chat session starts.
                        </p>
                        <button
                          type="button"
                          onClick={enterOptimizationMode}
                          disabled={loading}
                          class="mt-14 flex w-full items-center justify-center gap-3 rounded-2xl bg-primary px-6 py-5 text-lg font-bold text-white transition-colors hover:bg-primary-600 border-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {decisionMode === 'optimize' ? 'Examples Ready' : 'Set Up Examples'}
                          <span class="material-symbols-outlined">bolt</span>
                        </button>
                      </section>
                    </div>

                    <div class="border-t border-outline/10 pt-8 text-center text-sm text-on-surface-variant">
                      Need help deciding? Optimization is optional, but it works best when you can provide at least 3 grounded examples.
                    </div>

                    {decisionMode === 'optimize' ? (
                      <section class="rounded-[32px] border border-outline/10 bg-surface-container/30 p-6 md:p-8">
                        <div class="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                          <div>
                            <p class="m-0 text-xs font-bold uppercase tracking-[0.24em] text-primary">Training dataset</p>
                            <h3 class="m-0 mt-2 text-3xl font-bold text-on-surface">Add example input/output pairs</h3>
                            <p class="m-0 mt-3 max-w-3xl text-sm leading-relaxed text-on-surface-variant">
                              Ground the optimizer with realistic examples. We recommend at least 3 examples, but you can start with 1 if you just want a small first pass.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setExamples(prev => [...prev, createExampleDraft(fields.input_fields, fields.output_fields)]);
                              setFieldError('');
                            }}
                            class="inline-flex items-center justify-center gap-2 rounded-full border border-outline/20 bg-white px-5 py-3 text-sm font-semibold text-on-surface hover:border-primary/30 hover:text-primary transition-colors cursor-pointer"
                          >
                            <span class="material-symbols-outlined text-[18px]">add</span>
                            Add Example
                          </button>
                        </div>

                        <div class="mt-8 space-y-6">
                          {examples.map((example, index) => (
                            <article key={example.id} class="rounded-[28px] border border-outline/10 bg-white p-5 md:p-6 shadow-sm">
                              <div class="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                                <div>
                                  <p class="m-0 text-xs font-bold uppercase tracking-[0.22em] text-primary">Example {index + 1}</p>
                                  <p class="m-0 mt-2 text-sm text-on-surface-variant">
                                    Pair one realistic input with the exact structured output you want the optimizer to learn from.
                                  </p>
                                </div>
                                {examples.length > 1 ? (
                                  <button
                                    type="button"
                                    onClick={() => setExamples(prev => prev.filter(item => item.id !== example.id))}
                                    class="inline-flex items-center gap-2 rounded-full border border-outline/20 px-4 py-2 text-sm font-semibold text-on-surface-variant hover:border-error/40 hover:text-error transition-colors cursor-pointer"
                                  >
                                    <span class="material-symbols-outlined text-[18px]">delete</span>
                                    Remove
                                  </button>
                                ) : null}
                              </div>

                              <div class="mt-6 grid gap-6 xl:grid-cols-2">
                                <div class="space-y-4">
                                  <p class="m-0 text-xs font-bold uppercase tracking-[0.18em] text-on-surface-variant">Example input</p>
                                  <div class="grid gap-4">
                                    {fields.input_fields.map(field => (
                                      <label key={`${example.id}-${field.name}-input`} class="flex flex-col gap-2">
                                        <span class="text-xs font-bold uppercase tracking-[0.18em] text-on-surface-variant">
                                          {field.name} · {field.type}
                                        </span>
                                        {renderStructuredInput(
                                          field,
                                          example.agent_input[field.name] ?? '',
                                          (value) => {
                                            setExamples(prev => prev.map(item => item.id === example.id
                                              ? {
                                                ...item,
                                                agent_input: {
                                                  ...item.agent_input,
                                                  [field.name]: value,
                                                },
                                              }
                                              : item));
                                            setFieldError('');
                                          },
                                          loading,
                                        )}
                                      </label>
                                    ))}
                                  </div>
                                </div>

                                <div class="space-y-4">
                                  <p class="m-0 text-xs font-bold uppercase tracking-[0.18em] text-on-surface-variant">Expected output</p>
                                  <div class="grid gap-4">
                                    {fields.output_fields.map(field => (
                                      <label key={`${example.id}-${field.name}-output`} class="flex flex-col gap-2">
                                        <span class="text-xs font-bold uppercase tracking-[0.18em] text-on-surface-variant">
                                          {field.name} · {field.type}
                                        </span>
                                        {renderStructuredInput(
                                          field,
                                          example.expected_output[field.name] ?? '',
                                          (value) => {
                                            setExamples(prev => prev.map(item => item.id === example.id
                                              ? {
                                                ...item,
                                                expected_output: {
                                                  ...item.expected_output,
                                                  [field.name]: value,
                                                },
                                              }
                                              : item));
                                            setFieldError('');
                                          },
                                          loading,
                                        )}
                                      </label>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            </article>
                          ))}
                        </div>

                        <div class="mt-8 flex flex-col gap-4 border-t border-outline/10 pt-6 md:flex-row md:items-center md:justify-between">
                          <p class="m-0 text-sm text-on-surface-variant">
                            The optimizer will compile a session-bound DSPy program using your mission plus these examples.
                          </p>
                          <button
                            type="button"
                            onClick={handleOptimize}
                            disabled={loading}
                            class="inline-flex items-center justify-center gap-3 rounded-full bg-primary px-8 py-4 text-base font-bold text-white hover:bg-primary-600 transition-colors border-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            Run Optimizer
                            <span class="material-symbols-outlined">auto_awesome</span>
                          </button>
                        </div>
                      </section>
                    ) : null}
                  </div>
                ) : null}

                {fieldError ? (
                  <p class="error-badge inline-flex w-fit items-center gap-2 rounded-full bg-error/10 px-3 py-2 text-sm text-error font-medium">
                    <span class="material-symbols-outlined text-base">error</span>
                    {fieldError}
                  </p>
                ) : null}
              </div>

              <div class="flex items-center justify-between">
                <div class="flex gap-4">
                  {step > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setFieldError('');
                        if (step === STEPS.length - 1) {
                          setDecisionMode(null);
                        }
                        setStep(step - 1);
                      }}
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

                {currentStep.kind !== 'decision' ? (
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
                  <div class="text-sm text-on-surface-variant">
                    Choose a launch path to create the session.
                  </div>
                )}
              </div>

              {currentStep.kind !== 'decision' ? (
                <div class="pt-8 border-t border-outline/10 flex justify-center">
                  <button
                    type="button"
                    onClick={handleQuickFinish}
                    class="text-on-surface-variant/70 font-medium flex items-center gap-2 hover:text-primary transition-colors cursor-pointer bg-transparent border-none"
                    disabled={loading}
                  >
                    Go to Decision
                    <span class="material-symbols-outlined text-sm">north_east</span>
                  </button>
                </div>
              ) : null}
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
