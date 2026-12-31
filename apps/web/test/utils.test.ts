import { describe, expect, it } from 'vitest';
import type { ResultModel } from '@mcp-admin/core';
import { extractKeys, extractTables, firstToolName, groupTools, sourceTypeOf } from '../src/utils/tools';
import { toCsv } from '../src/utils/csv';
import { addHistory, loadHistory, loadLastParams, saveLastParams } from '../src/storage';

describe('tool grouping', () => {
  const tools = [
    { name: 'a', type: 'mysql-execute-sql', source: 'db', description: '', parameters: [] },
    { name: 'b', type: 'redis', source: 'cache', description: '', parameters: [] },
    { name: 'c', type: 'redis', source: 'cache', description: '', parameters: [] },
  ];

  it('groups by toolset and puts unreferenced tools under 其他工具', () => {
    const groups = groupTools({ tools, toolsets: [{ name: 'query-tools', tools: ['a', 'b', 'missing'] }] });
    expect(groups.map((g) => [g.name, g.tools.map((t) => t.name)])).toEqual([
      ['query-tools', ['a', 'b']],
      ['其他工具', ['c']],
    ]);
  });

  it('returns first tool and source type', () => {
    const server = { tools, toolsets: [{ name: 't', tools: ['b'] }], sources: [{ name: 'cache', type: 'redis' }] };
    expect(firstToolName(server)).toBe('b');
    expect(sourceTypeOf(server, tools[1]!)).toBe('redis');
    expect(firstToolName({ tools: [], toolsets: [] })).toBeUndefined();
  });
});

describe('extractTables', () => {
  it('extracts tables with column objects from rows', () => {
    const model: ResultModel = {
      kind: 'rows',
      columns: ['table_name', 'columns'],
      rows: [
        { table_name: 'users', columns: [{ name: 'id', type: 'int' }, { name: 'email' }] },
        { table_name: 'orders', columns: [] },
      ],
    };
    expect(extractTables(model)).toEqual([
      { name: 'users', columns: [{ name: 'id', type: 'int' }, { name: 'email' }] },
      { name: 'orders', columns: [] },
    ]);
  });

  it('extracts from flat column rows and from scalar lists', () => {
    const flat: ResultModel = {
      kind: 'rows',
      columns: ['table_name', 'column_name', 'column_type'],
      rows: [
        { table_name: 'users', column_name: 'id', column_type: 'int' },
        { table_name: 'users', column_name: 'email', column_type: 'varchar' },
      ],
    };
    expect(extractTables(flat)).toEqual([
      { name: 'users', columns: [{ name: 'id', type: 'int' }, { name: 'email', type: 'varchar' }] },
    ]);
    expect(extractTables({ kind: 'scalars', values: ['users', 'orders'] })).toEqual([
      { name: 'users', columns: [] },
      { name: 'orders', columns: [] },
    ]);
  });

  it('extracts from MySQL SHOW TABLES rows (Tables_in_<db> key)', () => {
    const showTables: ResultModel = {
      kind: 'rows',
      columns: ['Tables_in_hichat'],
      rows: [{ Tables_in_hichat: 'users' }, { Tables_in_hichat: 'orders' }],
    };
    expect(extractTables(showTables)).toEqual([
      { name: 'users', columns: [] },
      { name: 'orders', columns: [] },
    ]);
  });

  it('extracts from MCP Toolbox object_details format (double-serialised, ordinal_position sorted)', () => {
    const details = JSON.stringify({
      columns: [
        { column_name: 'email', data_type: 'varchar(64)', ordinal_position: 3 },
        { column_name: 'id',    data_type: 'bigint',      ordinal_position: 1 },
        { column_name: 'name',  data_type: 'varchar(64)', ordinal_position: 2 },
      ],
    });
    const model: ResultModel = {
      kind: 'rows',
      columns: ['object_name', 'object_details'],
      rows: [{ object_name: 'users', object_details: details }],
    };
    expect(extractTables(model)).toEqual([
      {
        name: 'users',
        columns: [
          { name: 'id',    type: 'bigint' },
          { name: 'name',  type: 'varchar(64)' },
          { name: 'email', type: 'varchar(64)' },
        ],
      },
    ]);
  });

  it('prefixes table name with schema_name when present (multi-database)', () => {
    const mkRow = (schema: string, table: string) => ({
      schema_name: schema,
      object_name: table,
      object_details: JSON.stringify({ columns: [{ column_name: 'id', data_type: 'bigint', ordinal_position: 1 }] }),
    });
    const model: ResultModel = {
      kind: 'rows',
      columns: ['schema_name', 'object_name', 'object_details'],
      rows: [mkRow('db_a', 'users'), mkRow('db_b', 'users'), mkRow('db_a', 'orders')],
    };
    expect(extractTables(model).map((t) => t.name)).toEqual(['db_a.users', 'db_b.users', 'db_a.orders']);
  });
});

describe('extractKeys', () => {
  it('handles arrays, nested arrays, rows and objects', () => {
    expect(extractKeys({ kind: 'scalars', values: ['a', ['b', 'c']] })).toEqual(['a', 'b', 'c']);
    expect(extractKeys({ kind: 'rows', columns: ['key'], rows: [{ key: 'x' }, { key: 'y' }] })).toEqual(['x', 'y']);
    expect(extractKeys({ kind: 'kv', entries: [{ key: 'k', value: 'v' }] })).toEqual(['k']);
    expect(extractKeys({ kind: 'empty' })).toEqual([]);
  });
});

describe('csv', () => {
  it('escapes quotes, commas and newlines and adds a BOM', () => {
    const csv = toCsv(['a', 'b'], [{ a: 'x,y', b: 'say "hi"' }, { a: null, b: 1 }]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toBe('\uFEFFa,b\r\n"x,y","say ""hi"""\r\n,1');
  });
});

describe('storage', () => {
  it('round-trips last params and limits history to 20 entries (newest first)', () => {
    saveLastParams('s', 't', { key: 'a' });
    expect(loadLastParams('s', 't')).toEqual({ key: 'a' });
    expect(loadLastParams('s', 'other')).toBeUndefined();
    for (let i = 0; i < 25; i++) {
      addHistory('s', 't', { params: { i }, ok: true, durationMs: i });
    }
    const history = loadHistory('s', 't');
    expect(history).toHaveLength(20);
    expect(history[0]!.params).toEqual({ i: 24 });
  });
});
