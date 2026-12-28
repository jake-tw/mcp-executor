import { mergeToolSchema } from './mergeToolSchema';
import type { FormField, McpToolSchema, ParamMeta, ToolMeta, Widget } from './types';

/** Parameters that a tool type implies even when the YAML does not declare them. */
export const IMPLICIT_PARAMS: Record<string, ParamMeta[]> = {
  'mysql-execute-sql': [
    {
      name: 'sql',
      type: 'string',
      required: true,
      description: '要執行的 SQL 語句（僅限唯讀查詢）',
    },
  ],
  'mysql-list-tables': [
    {
      name: 'table_names',
      type: 'string',
      required: false,
      description: '要列出的資料表，以逗號分隔；留空列出全部',
    },
  ],
};

const LABELS: Record<string, string> = {
  sql: 'SQL',
  key: 'Key',
  field: 'Field',
  pattern: 'Key pattern',
  cursor: 'Cursor',
  count: 'Count',
  start: 'Start',
  stop: 'Stop',
  table_names: '資料表',
  value: 'Value',
  member: 'Member',
  score: 'Score',
};

const PLACEHOLDERS: Record<string, string> = {
  key: '例如 user:1',
  field: '例如 name',
  pattern: '例如 user:*',
  cursor: '首次使用 0',
  count: '例如 100',
  start: '0',
  stop: '-1 表示到最後',
};

/** Defaults derived from the Redis command template when the YAML gives none. */
export function redisCommandDefaults(command: string): Record<string, string> {
  switch (command.toUpperCase()) {
    case 'SCAN':
      return { cursor: '0', pattern: '*', count: '100' };
    case 'KEYS':
      return { pattern: '*' };
    case 'LRANGE':
    case 'ZRANGE':
      return { start: '0', stop: '-1' };
    default:
      return {};
  }
}

function reorderByCommand(params: ParamMeta[], tool: ToolMeta): ParamMeta[] {
  const tokens = tool.commands?.[0];
  if (!tokens) return params;
  const order = tokens.filter((t) => t.startsWith('$')).map((t) => t.slice(1));
  const indexed = params.map((p, i) => ({ p, i }));
  indexed.sort((a, b) => {
    const ai = order.indexOf(a.p.name);
    const bi = order.indexOf(b.p.name);
    if (ai === -1 && bi === -1) return a.i - b.i;
    if (ai === -1) return 1;
    if (bi === -1) return -1;
    return ai - bi;
  });
  return indexed.map((x) => x.p);
}

function widgetFor(tool: ToolMeta, param: ParamMeta): Widget {
  if (param.name === 'sql' && (tool.type === 'mysql-execute-sql' || tool.type.endsWith('execute-sql'))) return 'sql';
  if (param.enum && param.enum.length > 0) return 'select';
  switch (param.type) {
    case 'boolean':
      return 'switch';
    case 'integer':
    case 'number':
      return 'number';
    case 'array':
      return 'tags';
    case 'object':
      return 'json';
    default:
      break;
  }
  if (tool.type === 'redis') {
    if (param.name === 'key') return 'key';
    if (param.name === 'pattern') return 'pattern';
  }
  return 'text';
}

function labelFor(name: string): string {
  return LABELS[name] ?? name.replace(/[_-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Turns a tool declaration (+ the MCP tool schema when available) into the
 * list of form fields that the dynamic form renders.
 */
export function buildFormSchema(tool: ToolMeta, mcpTool?: McpToolSchema): FormField[] {
  let params = mergeToolSchema(tool, mcpTool);

  for (const implicit of IMPLICIT_PARAMS[tool.type] ?? []) {
    const idx = params.findIndex((p) => p.name === implicit.name);
    if (idx >= 0) {
      const existing = params[idx]!;
      params[idx] = {
        ...existing,
        required: existing.required || implicit.required,
        description: existing.description ?? implicit.description,
      };
    } else if (implicit.name === 'sql' || implicit.required) {
      // Main input of the tool: put it first.
      params = [{ ...implicit }, ...params];
    } else {
      params = [...params, { ...implicit }];
    }
  }

  if (tool.type === 'redis') params = reorderByCommand(params, tool);

  const cmd = tool.commands?.[0]?.[0]?.toUpperCase() ?? '';
  const redisDefaults = tool.type === 'redis' ? redisCommandDefaults(cmd) : {};

  return params.map((p) => {
    const widget = widgetFor(tool, p);
    const defaultValue = p.default ?? redisDefaults[p.name];
    const field: FormField = {
      name: p.name,
      label: labelFor(p.name),
      type: p.type,
      required: p.required,
      widget,
    };
    if (defaultValue !== undefined) field.defaultValue = defaultValue;
    if (p.description) field.description = p.description;
    if (p.enum) field.options = p.enum;
    if (PLACEHOLDERS[p.name] && widget !== 'sql') field.placeholder = PLACEHOLDERS[p.name];
    return field;
  });
}
