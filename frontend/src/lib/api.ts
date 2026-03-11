/**
 * API client for the autoprompter backend.
 */

import type { AgentField, StructuredValues } from './agent-schema';

const API_BASE_URL = import.meta.env.PUBLIC_API_URL ?? 'http://localhost:8000';

export interface CreateAgentRequest {
  input_fields: AgentField[];
  output_fields: AgentField[];
  mission: string;
}

export interface CreateAgentResponse {
  agent_id: string;
  agent_name?: string;
  session_id: string;
}

export interface OptimizationExample {
  agent_input: StructuredValues;
  expected_output: StructuredValues;
}

export interface OptimizationMetadata {
  optimizer: 'MIPROv2';
  example_count: number;
}

export interface OptimizeAgentRequest extends CreateAgentRequest {
  examples: OptimizationExample[];
}

export interface OptimizeAgentResponse {
  agent_id: string;
  agent_name?: string;
  session_id: string;
  optimization: OptimizationMetadata;
}

export interface AgentSummary {
  id: string;
  name?: string;
  mission: string;
  input_fields: AgentField[];
  output_fields: AgentField[];
  optimization?: OptimizationMetadata | null;
  session_count: number;
  updated_at: string;
  last_activity_at?: string | null;
}

export interface RecentSessionSummary {
  session_id: string;
  session_name?: string;
  agent_id: string;
  agent_name?: string;
  mission: string;
  updated_at: string;
  last_activity_at: string;
  message_count: number;
}

export interface HomeResponse {
  agents: AgentSummary[];
  recent_sessions: RecentSessionSummary[];
}

export interface SessionMessage {
  id?: number;
  role: 'user' | 'assistant';
  content: Record<string, unknown>;
  reasoning?: string;
  created_at?: string;
}

export interface SessionDetailResponse {
  session_id: string;
  session_name?: string;
  created_at: string;
  updated_at: string;
  last_message_at?: string | null;
  agent: {
    id: string;
    name?: string;
    mission: string;
    input_fields: AgentField[];
    output_fields: AgentField[];
    optimization?: OptimizationMetadata | null;
  };
  messages: SessionMessage[];
}

export interface NewSessionResponse {
  session_id: string;
}

export interface ChatRequest {
  session_id: string;
  agent_input: StructuredValues;
  model?: string;
}

export interface ChatResponse {
  output: Record<string, unknown>;
  reasoning?: string;
  agent_name?: string;
  session_name?: string;
}

export class ApiError extends Error {
  constructor(public readonly status: number | null, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new ApiError(null, 'Network error — check your connection');
  }

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const message = (data as { error?: string }).error ?? response.statusText;
    throw new ApiError(response.status, message);
  }

  return response.json() as Promise<T>;
}

function postJson<T>(url: string, body: unknown): Promise<T> {
  return apiFetch<T>(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export function createAgent(spec: CreateAgentRequest): Promise<CreateAgentResponse> {
  return postJson<CreateAgentResponse>(`${API_BASE_URL}/api/v1/agents`, spec);
}

export function optimizeAgent(spec: OptimizeAgentRequest): Promise<OptimizeAgentResponse> {
  return postJson<OptimizeAgentResponse>(`${API_BASE_URL}/api/v1/agents/optimize`, spec);
}

export function createSession(agentId: string): Promise<NewSessionResponse> {
  return postJson<NewSessionResponse>(`${API_BASE_URL}/api/v1/agents/${agentId}/sessions`, {});
}

export function fetchHome(): Promise<HomeResponse> {
  return apiFetch<HomeResponse>(`${API_BASE_URL}/api/v1/home`);
}

export function fetchSession(sessionId: string): Promise<SessionDetailResponse> {
  return apiFetch<SessionDetailResponse>(`${API_BASE_URL}/api/v1/sessions/${sessionId}`);
}

export function sendMessage(req: ChatRequest): Promise<ChatResponse> {
  return postJson<ChatResponse>(`${API_BASE_URL}/api/v1/chat`, req);
}
