/**
 * API client for the autoprompter backend.
 *
 * Astro exposes PUBLIC_ env vars via import.meta.env.
 * Backend URL is set in .env: PUBLIC_API_URL=http://localhost:8000
 */

import type { AgentField, StructuredValues } from './agent-schema';

const API_BASE_URL = import.meta.env.PUBLIC_API_URL ?? 'http://localhost:8000';

export interface CreateAgentRequest {
  input_fields: AgentField[];
  output_fields: AgentField[];
  mission: string;
}

export interface CreateAgentResponse {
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
  session_id: string;
  optimization: OptimizationMetadata;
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
}

/**
 * Thrown for any unsuccessful API call.
 * status is null for network failures (fetch threw), a number for HTTP errors.
 */
export class ApiError extends Error {
  constructor(public readonly status: number | null, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

async function apiFetch<T>(url: string, body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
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

export async function createAgent(
  spec: CreateAgentRequest
): Promise<CreateAgentResponse> {
  return apiFetch<CreateAgentResponse>(`${API_BASE_URL}/api/v1/agent`, spec);
}

export async function optimizeAgent(
  spec: OptimizeAgentRequest
): Promise<OptimizeAgentResponse> {
  return apiFetch<OptimizeAgentResponse>(`${API_BASE_URL}/api/v1/agent/optimize`, spec);
}

export async function sendMessage(req: ChatRequest): Promise<ChatResponse> {
  return apiFetch<ChatResponse>(`${API_BASE_URL}/api/v1/chat`, req);
}
