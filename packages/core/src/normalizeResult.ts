import type { ResultModel } from './types';

export class ToolCallError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ToolCallError';
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function classifyValue(value: unknown): ResultModel {
  if (value === null || value === undefined) return { kind: 'empty' };
  if (Array.isArray(value)) {
    if (value.length === 0) return { kind: 'empty' };
    if (value.every((item) => isRecord(item))) {
      const rows = value as Record<string, unknown>[];
      const columns: string[] = [];
      for (const row of rows) {
        for (const key of Object.keys(row)) {
          if (!columns.includes(key)) columns.push(key);
        }
      }
      return { kind: 'rows', columns, rows };
    }
    return { kind: 'scalars', values: value };
  }
  if (isRecord(value)) {
    return { kind: 'kv', entries: Object.entries(value).map(([key, v]) => ({ key, value: v })) };
  }
  return { kind: 'scalar', value };
}

function classifyPayload(payload: unknown): ResultModel {
  if (typeof payload === 'string') {
    const trimmed = payload.trim();
    if (trimmed === '') return { kind: 'empty' };
    try {
      return classifyValue(JSON.parse(trimmed));
    } catch {
      return { kind: 'raw', text: payload };
    }
  }
  return classifyValue(payload);
}

/**
 * Normalises several result shapes into one model:
 * - an MCP `tools/call` result ({ content, structuredContent?, isError? })
 * - a raw value (already unwrapped, or a REST-style { result } payload)
 */
export function normalizeMcpResult(callResult: unknown): ResultModel {
  if (!isRecord(callResult)) return classifyPayload(callResult);

  const content = Array.isArray(callResult.content) ? callResult.content : [];
  const text = content
    .filter(isRecord)
    .filter((c) => c.type === 'text' && typeof c.text === 'string')
    .map((c) => c.text as string)
    .join('\n');

  if (callResult.isError === true) {
    throw new ToolCallError(text.trim() || '工具執行失敗');
  }

  if ('structuredContent' in callResult && callResult.structuredContent !== undefined) {
    return classifyValue(callResult.structuredContent);
  }
  if (content.length > 0) {
    // When each content item carries an independent JSON payload (e.g. MCP
    // Toolbox returning one item per table), parse them individually and
    // treat the collection as rows/scalars rather than joining then parsing.
    if (content.length > 1) {
      const texts = content
        .filter(isRecord)
        .filter((c) => c.type === 'text' && typeof c.text === 'string')
        .map((c) => c.text as string);
      const items: unknown[] = [];
      let allParsed = true;
      for (const t of texts) {
        try { items.push(JSON.parse(t)); } catch { allParsed = false; break; }
      }
      if (allParsed && items.length > 0) return classifyValue(items);
    }
    return classifyPayload(text);
  }
  if ('result' in callResult) return classifyPayload(callResult.result);
  return classifyValue(callResult);
}
