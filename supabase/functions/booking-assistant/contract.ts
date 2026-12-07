export const replyActions = ['more_information', 'photos', 'issue', 'quotation', 'appointment', 'professional'] as const;
export type ReplyAction = (typeof replyActions)[number];
export type Mode = 'quote' | 'translate' | 'reply';

export type AiQuote = {
  issue_summary: string;
  possible_causes: string[];
  recommended_solution: string;
  materials: { name: string; cost_lkr: number }[];
  tools: string[];
  duration_minutes: number;
  labour_lkr: number;
  transport_lkr: number;
  safety: string[];
  questions: string[];
  assumptions: string[];
};

const text = { type: 'string' };
const amount = { type: 'number' };
const list = { type: 'array', items: text };
const properties = {
  issue_summary: text, possible_causes: list, recommended_solution: text,
  materials: { type: 'array', items: { type: 'object', properties: { name: text, cost_lkr: amount },
    required: ['name', 'cost_lkr'] } },
  tools: list, duration_minutes: { type: 'integer' }, labour_lkr: amount, transport_lkr: amount,
  safety: list, questions: list, assumptions: list,
};

export const quoteSchema = { type: 'object', properties, required: Object.keys(properties) };
export const messageSchema = { type: 'object', properties: { text }, required: ['text'] };

const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const isMoney = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 9999999;
const isList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length <= 12 && value.every((item) => isText(item, 300));

export function validateAiQuote(value: unknown): AiQuote | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  if (!isText(row.issue_summary, 700) || !isText(row.recommended_solution, 1100)
    || !isList(row.possible_causes) || !isList(row.tools) || !isList(row.safety)
    || !isList(row.questions) || !isList(row.assumptions)
    || typeof row.duration_minutes !== 'number' || !Number.isInteger(row.duration_minutes)
    || row.duration_minutes < 1 || row.duration_minutes > 525600
    || !isMoney(row.labour_lkr) || !isMoney(row.transport_lkr)
    || !Array.isArray(row.materials) || row.materials.length > 12
    || !row.materials.every((item) => item && isText(item.name, 150) && isMoney(item.cost_lkr))) return null;
  if (row.labour_lkr + row.transport_lkr + row.materials.reduce((sum, item) => sum + item.cost_lkr, 0) > 99999999.99) return null;
  return {
    issue_summary: row.issue_summary, possible_causes: row.possible_causes, recommended_solution: row.recommended_solution,
    materials: row.materials.map(({ name, cost_lkr }) => ({ name, cost_lkr })),
    tools: row.tools, duration_minutes: row.duration_minutes, labour_lkr: row.labour_lkr, transport_lkr: row.transport_lkr,
    safety: row.safety, questions: row.questions, assumptions: row.assumptions,
  };
}

export function validateAiMessage(value: unknown, limit = 4000): string | null {
  const message = value && typeof value === 'object' && 'text' in value ? value.text : null;
  return isText(message, limit) ? message.trim() : null;
}
