/**
 * Provider seam for a future LLM integration. No vendor SDK is used.
 *
 * The assistant currently answers only via allowlisted deterministic analytics
 * tools. If an external LLM is ever wired in (e.g. via an LLM_PROVIDER env
 * var), it should be added as another LlmProvider implementation and swapped
 * in through the AI_PROVIDER token — the service contract stays the same.
 */
export interface LlmProvider {
  readonly name: string;
  readonly model?: string;
  /** Optional free-form completion. Deterministic providers omit it. */
  complete?(prompt: string, context: unknown): Promise<string>;
}

/**
 * Default provider: performs no generation. Answers are produced entirely by
 * the deterministic analytics tools, so `complete` is intentionally absent.
 */
export class DeterministicAssistantProvider implements LlmProvider {
  readonly name = 'deterministic';
}

/** Alias kept for clarity at call sites that expect an explicit no-op LLM. */
export const NoOpLlmProvider = DeterministicAssistantProvider;

export const AI_PROVIDER = Symbol('AI_PROVIDER');
