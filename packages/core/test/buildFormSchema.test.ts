import { describe, expect, it } from 'vitest';
import { buildFormSchema } from '../src/buildFormSchema';
import { mergeToolSchema } from '../src/mergeToolSchema';
import type { ToolMeta } from '../src/types';

const tool = (overrides: Partial<ToolMeta> & Pick<ToolMeta, 'name' | 'type'>): ToolMeta => ({
  source: 's',
  description: '',
  parameters: [],
  ...overrides,
});

const redisTool = (cmd: string, parameters: ToolMeta['parameters']) =>
  tool({
    name: `redis_${cmd.toLowerCase()}`,
    type: 'redis',
    parameters,
    commands: [[cmd, ...parameters.map((p) => `$${p.name}`)]],
  });

describe('mergeToolSchema', () => {
  it('brings in parameters that only exist in the MCP inputSchema (e.g. sql)', () => {
    const t = tool({ name: 'mysql_execute_sql', type: 'mysql-execute-sql' });
    const params = mergeToolSchema(t, {
      name: 'mysql_execute_sql',
      inputSchema: {
        type: 'object',
        properties: { sql: { type: 'string', description: 'SQL 語句' } },
        required: ['sql'],
      },
    });
    expect(params).toEqual([{ name: 'sql', type: 'string', description: 'SQL 語句', required: true }]);
  });

  it('lets the MCP schema override type and enum, YAML order is kept', () => {
    const t = redisTool('SCAN', [
      { name: 'cursor', type: 'string', required: true, description: '游標' },
      { name: 'count', type: 'string', required: true },
    ]);
    const params = mergeToolSchema(t, {
      name: t.name,
      inputSchema: {
        properties: {
          count: { type: 'integer' },
          cursor: { type: 'string' },
          pattern: { type: 'string', description: 'pattern' },
        },
        required: ['cursor', 'pattern'],
      },
    });
    expect(params.map((p) => p.name)).toEqual(['pattern', 'cursor', 'count']);
    expect(params[0]).toMatchObject({ name: 'pattern', required: true, type: 'string' });
    expect(params[1]).toMatchObject({ name: 'cursor', required: true, description: '游標' });
    expect(params[2]).toMatchObject({ name: 'count', required: false, type: 'integer' });
  });

  it('falls back to YAML parameters when there is no MCP tool', () => {
    const t = redisTool('GET', [{ name: 'key', type: 'string', required: true }]);
    expect(mergeToolSchema(t, undefined)).toEqual(t.parameters);
  });
});

describe('buildFormSchema', () => {
  it('adds implicit sql parameter when the MCP schema is unavailable', () => {
    const fields = buildFormSchema(tool({ name: 'mysql_execute_sql', type: 'mysql-execute-sql' }));
    expect(fields).toHaveLength(1);
    expect(fields[0]).toMatchObject({ name: 'sql', widget: 'sql', required: true, label: 'SQL' });
  });

  it('keeps a single sql field when both YAML and MCP provide it', () => {
    const fields = buildFormSchema(tool({ name: 'mysql_execute_sql', type: 'mysql-execute-sql' }), {
      name: 'mysql_execute_sql',
      inputSchema: { properties: { sql: { type: 'string', description: '查詢語句' } }, required: ['sql'] },
    });
    expect(fields.map((f) => f.name)).toEqual(['sql']);
    expect(fields[0]).toMatchObject({ widget: 'sql', required: true, description: '查詢語句' });
  });

  it('mysql_list_tables has an optional table_names field', () => {
    const fields = buildFormSchema(tool({ name: 'mysql_list_tables', type: 'mysql-list-tables' }));
    expect(fields).toEqual([
      expect.objectContaining({ name: 'table_names', required: false, widget: 'text' }),
    ]);
  });

  it('redis SCAN gets defaults and key widgets', () => {
    const t = redisTool('SCAN', [
      { name: 'cursor', type: 'string', required: true },
      { name: 'pattern', type: 'string', required: true },
      { name: 'count', type: 'string', required: true },
    ]);
    const fields = buildFormSchema(t);
    expect(fields.map((f) => [f.name, f.defaultValue, f.widget])).toEqual([
      ['cursor', '0', 'text'],
      ['pattern', '*', 'pattern'],
      ['count', '100', 'text'],
    ]);
  });

  it('redis GET / HGET / LRANGE / KEYS derive labels, ordering and defaults', () => {
    const get = buildFormSchema(redisTool('GET', [{ name: 'key', type: 'string', required: true }]));
    expect(get[0]).toMatchObject({ name: 'key', label: 'Key', widget: 'key' });

    const lrange = buildFormSchema(
      tool({
        name: 'redis_lrange',
        type: 'redis',
        commands: [['LRANGE', '$key', '$start', '$stop']],
        parameters: [
          { name: 'stop', type: 'string', required: true },
          { name: 'key', type: 'string', required: true },
          { name: 'start', type: 'string', required: true },
        ],
      }),
    );
    expect(lrange.map((f) => [f.name, f.defaultValue])).toEqual([
      ['key', undefined],
      ['start', '0'],
      ['stop', '-1'],
    ]);

    const keys = buildFormSchema(redisTool('KEYS', [{ name: 'pattern', type: 'string', required: true }]));
    expect(keys[0]).toMatchObject({ defaultValue: '*', widget: 'pattern' });
  });

  it('maps parameter types to widgets and enum to select options', () => {
    const t = tool({
      name: 'generic',
      type: 'generic',
      parameters: [
        { name: 'a', type: 'boolean', required: false },
        { name: 'b', type: 'integer', required: false },
        { name: 'c', type: 'array', required: false },
        { name: 'd', type: 'string', required: false, enum: ['x', 'y'] },
        { name: 'e', type: 'string', required: false },
      ],
    });
    expect(buildFormSchema(t).map((f) => f.widget)).toEqual(['switch', 'number', 'tags', 'select', 'text']);
    expect(buildFormSchema(t)[3]!.options).toEqual(['x', 'y']);
  });

  it('unknown tool types with no parameters produce no fields', () => {
    expect(buildFormSchema(tool({ name: 'ghost', type: 'nothing' }))).toEqual([]);
  });
});
