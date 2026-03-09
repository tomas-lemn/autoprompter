import { useState, useEffect, useRef } from 'preact/hooks';
import { createAgent, ApiError, type CreateAgentRequest } from '../lib/api';
import HistoryDrawer, { loadHistory, saveHistoryEntry, type HistoryEntry } from './HistoryDrawer';

const STEPS = [
  {
    field: 'input_description' as const,
    stepLabel: 'STEP 1 OF 3',
    title: 'Create an Agent',
    sidebarTitle: 'Input description',
    sidebarSubtitle: 'Define the source data',
    subtitle: 'Define your agent... Create custom AI agents with input, output, and mission descriptions.',
    fieldLabel: 'INPUT DESCRIPTION',
    placeholder: 'Describe what the agent should receive as input',
    hint: 'Press Enter for next step',
    helper: 'Be concrete about the raw material the agent receives: a brief, transcript, support ticket, notes, or dataset.',
    tip: '"A great agent starts with clear expectations. Think about exactly what information your agent will process first."',
  },
  {
    field: 'output_description' as const,
    stepLabel: 'STEP 2 OF 3',
    title: 'Shape the final result',
    sidebarTitle: 'Output description',
    sidebarSubtitle: 'Shape the final result',
    subtitle: 'Define your agent... Create custom AI agents with input, output, and mission descriptions.',
    fieldLabel: 'OUTPUT DESCRIPTION',
    placeholder: 'Describe what the agent should produce as output',
    hint: 'Press Enter for next step',
    helper: 'Describe the final artifact clearly: summary, checklist, email draft, recommendation, or decision memo.',
    tip: '"A great agent starts with clear expectations. Think about exactly what information your agent will process first."',
  },
  {
    field: 'mission' as const,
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
  }, [toast.id]);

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

export default function SpecForm() {
  const [fields, setFields] = useState<CreateAgentRequest>({
    input_description: '',
    output_description: '',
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

  // Recreate agent flow: pre-fill fields from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem('autoprompter_recreate_spec');
      if (raw) {
        const spec = JSON.parse(raw);
        setFields(prev => ({ ...prev, ...spec }));
        localStorage.removeItem('autoprompter_recreate_spec');
      }
      const notice = localStorage.getItem('autoprompter_recreate_notice');
      if (notice) {
        setRecreatedNotice(notice);
        localStorage.removeItem('autoprompter_recreate_notice');
      }
    } catch { /* ignore corrupt data */ }
  }, []);

  useEffect(() => {
    try {
      const [latest] = loadHistory();
      setRecentEntry(latest ?? null);
    } catch {
      setRecentEntry(null);
    }
  }, []);

  // Auto-focus textarea on step change
  useEffect(() => {
    textareaRef.current?.focus();
  }, [step]);

  const handleChange = (e: Event) => {
    const value = (e.target as HTMLTextAreaElement).value;
    const field = STEPS[step].field;
    setFields(prev => ({ ...prev, [field]: value }));
  };

  const validateCurrentField = (): boolean => {
    if (!fields[STEPS[step].field].trim()) {
      setFieldError('This field is required');
      return false;
    }
    setFieldError('');
    return true;
  };

  const advanceStep = () => {
    if (!validateCurrentField()) return;
    if (step < 2) {
      setStep(step + 1);
    } else {
      handleSubmit();
    }
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      advanceStep();
    }
  };

  const handleSubmit = async () => {
    // Validate all fields
    for (let i = 0; i < STEPS.length; i++) {
      if (!fields[STEPS[i].field].trim()) {
        setStep(i);
        setFieldError('This field is required');
        return;
      }
    }
    setFieldError('');
    setLoading(true);
    try {
      const { session_id } = await createAgent(fields);
      saveHistoryEntry({
        session_id,
        input_description: fields.input_description,
        output_description: fields.output_description,
        mission: fields.mission,
        timestamp: Date.now(),
        updated_at: Date.now(),
        title: fields.mission,
        messages: [],
      } satisfies HistoryEntry);
      window.setTimeout(() => {
        window.location.href = `/chat?session=${session_id}`;
      }, 220);
    } catch (err) {
      const text = err instanceof ApiError ? err.message : 'Unexpected error — please try again';
      setToast({ id: Date.now(), text });
      setLoading(false);
    }
  };

  const currentStep = STEPS[step];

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

      {/* LEFT SIDEBAR */}
      <aside class="hidden md:flex w-[400px] bg-primary text-white p-8 md:p-12 flex-col justify-between shrink-0 h-screen overflow-y-auto">
        <div>
          {/* Logo */}
          <div class="flex items-center gap-3 mb-16">
            <div class="bg-white/20 p-2 rounded-xl">
              <span class="material-symbols-outlined text-3xl">smart_toy</span>
            </div>
            <h1 class="text-2xl font-bold tracking-tight">autoprompter</h1>
          </div>

          {/* Vertical stepper */}
          <div class="flex flex-col gap-10">
            {STEPS.map((s, i) => (
              <div
                key={i}
                class={`flex items-start gap-4 ${i !== step && i >= step ? 'opacity-50' : ''}`}
              >
                <div class="flex flex-col items-center">
                  {/* Step circle */}
                  <div
                    class={`step-indicator w-8 h-8 rounded-full border-2 flex items-center justify-center text-sm font-bold ${
                      i < step
                        ? 'border-white/50 text-white'
                        : i === step
                          ? 'bg-white text-primary border-white'
                          : 'border-white/50 text-white/70'
                    }`}
                  >
                    {i < step ? (
                      <span class="material-symbols-outlined text-[16px]">check</span>
                    ) : (
                      i + 1
                    )}
                  </div>
                  {/* Connector line */}
                  {i < 2 && (
                    <div class={`w-0.5 h-12 my-2 ${i < step ? 'bg-white/50' : 'bg-white/30'}`} />
                  )}
                </div>
                <div>
                  <h3 class="font-medium text-lg leading-tight">{s.sidebarTitle}</h3>
                  <p class="text-white/60 text-sm mt-1">{s.sidebarSubtitle}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Tip card */}
          <div class="mt-20 p-6 bg-white/10 rounded-2xl border border-white/10">
            <span class="material-symbols-outlined text-4xl mb-4 opacity-80">psychology_alt</span>
            <p class="text-sm italic leading-relaxed text-white/80">
              {currentStep.tip}
            </p>
          </div>
        </div>

        {/* History button */}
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

      {/* RIGHT CONTENT AREA */}
      <main class="flex-1 bg-white flex items-center justify-center p-8 md:p-24 overflow-y-auto h-screen">
        <div class="w-full max-w-3xl">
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
                    {recentEntry.title || recentEntry.mission || 'Untitled agent'}
                  </p>
                  <p class="m-0 mt-1 text-sm text-on-surface-variant">
                    {recentEntry.messages.length > 0
                      ? `Continue where you left off with ${recentEntry.messages.length} saved messages.`
                      : 'Reopen the most recent agent session and continue the conversation.'}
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
                Your last agent setup was restored here so you can recreate it without starting over.
              </p>
            </div>
          )}

          {/* Toast */}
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
              <p class="text-on-surface-variant text-lg mt-4 max-w-xl">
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
                <div class="relative group">
                  <textarea
                    ref={textareaRef}
                    class={`w-full min-h-[300px] text-xl font-light rounded-3xl border-2 bg-transparent px-8 py-8 text-on-surface placeholder:text-on-surface-variant/30 focus:border-primary focus:ring-4 focus:ring-primary/10 transition-all resize-none shadow-sm hover:border-primary/50 ${fieldError ? 'border-error/50 ring-4 ring-error/10' : 'border-outline/20'}`}
                    value={fields[currentStep.field]}
                    onInput={handleChange}
                    onKeyDown={handleKeyDown}
                    placeholder={currentStep.placeholder}
                    disabled={loading}
                  />
                  <div class="absolute bottom-6 right-8 text-on-surface-variant/40 text-sm">
                    {currentStep.hint}
                  </div>
                </div>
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

      {/* Mobile: bottom history button (shown on small screens) */}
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
