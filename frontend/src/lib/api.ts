/**
 * API client for the autoprompter backend.
 *
 * Astro exposes PUBLIC_ env vars via import.meta.env.
 * Backend URL is set in .env: PUBLIC_API_URL=http://localhost:8000
 */

const API_BASE_URL = import.meta.env.PUBLIC_API_URL ?? "http://localhost:8000";

// ── Request / Response types ──────────────────────────────────────────────────

export interface CreateAgentRequest {
  input_description: string;
  output_description: string;
  mission: string;
  model?: string;  // chosen model slug (optional)
}

export interface CreateAgentResponse {
  session_id: string;
}

export interface ChatRequest {
  session_id: string;
  agent_input: string;
  model?: string;  // per-request model override (optional)
}

export interface ChatResponse {
  agent_output: string;
  reasoning?: string;
  [key: string]: unknown;
}

// ── Error class ───────────────────────────────────────────────────────────────

/**
 * Thrown for any unsuccessful API call.
 * status is null for network failures (fetch threw), a number for HTTP errors.
 */
export class ApiError extends Error {
  constructor(public readonly status: number | null, message: string) {
    super(message);
    this.name = "ApiError";
  }
}

// ── Private fetch helper ──────────────────────────────────────────────────────

async function apiFetch<T>(url: string, body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(null, "Network error — check your connection");
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const message = (data as { error?: string }).error ?? response.statusText;
    throw new ApiError(response.status, message);
  }
  return response.json() as Promise<T>;
}

// ── Public API functions ──────────────────────────────────────────────────────

/**
 * Create a new agent session.
 * Calls POST /api/v1/agent and returns the session_id on success.
 */
export async function createAgent(
  spec: CreateAgentRequest
): Promise<CreateAgentResponse> {
  return apiFetch<CreateAgentResponse>(`${API_BASE_URL}/api/v1/agent`, spec);
}

/**
 * Send a message to an existing agent session.
 * Calls POST /api/v1/chat and returns agent_output (plus optional reasoning) on success.
 */
export async function sendMessage(req: ChatRequest): Promise<ChatResponse> {
  return apiFetch<ChatResponse>(`${API_BASE_URL}/api/v1/chat`, req);
}
