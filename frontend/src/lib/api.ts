/**
 * API client — implemented in Phase 4.
 *
 * Astro exposes PUBLIC_ env vars via import.meta.env.
 * Backend URL is set in .env: PUBLIC_API_URL=http://localhost:8000
 */

const API_BASE_URL = import.meta.env.PUBLIC_API_URL ?? "http://localhost:8000";

export interface GeneratePromptRequest {
  intention: string;
}

export interface GeneratePromptResponse {
  agent_prompt: string;
}

/**
 * Generate an agent prompt from an intention string.
 * Phase 4 placeholder — not yet connected to the backend.
 */
export async function generatePrompt(
  _request: GeneratePromptRequest
): Promise<GeneratePromptResponse> {
  // TODO Phase 4: POST to ${API_BASE_URL}/api/v1/generate-prompt
  throw new Error(
    `generatePrompt not yet implemented. API base: ${API_BASE_URL}`
  );
}
