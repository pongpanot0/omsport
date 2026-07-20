/**
 * Keyword/regex allowlist intent parser.
 * Never interprets free text as executable instructions — a question either
 * matches a known analytics intent or falls through to `unsupported`.
 */
export type AiIntent =
  | 'top_products'
  | 'branch_sales'
  | 'revenue_summary'
  | 'low_stock'
  | 'pending_approvals'
  | 'unsupported';

interface IntentRule {
  intent: Exclude<AiIntent, 'unsupported'>;
  test: (text: string) => boolean;
}

// Order matters: more specific intents are checked before broader ones
// (e.g. "branch sales" must win over the generic "sales" in revenue_summary).
const RULES: IntentRule[] = [
  {
    intent: 'low_stock',
    test: (t) => /\blow[\s-]?stock\b/.test(t) || /\bout of stock\b/.test(t),
  },
  {
    intent: 'pending_approvals',
    test: (t) => /\bpending approvals?\b/.test(t),
  },
  {
    intent: 'top_products',
    test: (t) =>
      /\btop[\s-]?selling\b/.test(t) ||
      /\bbest[\s-]?selling\b/.test(t) ||
      /\b(top|best) products?\b/.test(t),
  },
  {
    intent: 'branch_sales',
    test: (t) =>
      /\bbranch(es)?\b/.test(t) &&
      /\b(sales|declining|performance)\b/.test(t),
  },
  {
    intent: 'revenue_summary',
    test: (t) => /\brevenue\b/.test(t) || /\bsales this month\b/.test(t),
  },
];

export function parseIntent(content: string): AiIntent {
  const text = content.toLowerCase();
  for (const rule of RULES) {
    if (rule.test(text)) {
      return rule.intent;
    }
  }
  return 'unsupported';
}

export const SUPPORTED_QUESTIONS: string[] = [
  'Which are our top selling products?',
  'How are branch sales performing?',
  'What is our revenue this month?',
  'Which items are low on stock?',
  'How many orders are pending approval?',
];
