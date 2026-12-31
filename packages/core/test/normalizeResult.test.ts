import { describe, expect, it } from 'vitest';
import { normalizeMcpResult, ToolCallError } from '../src/normalizeResult';

const textResult = (text: string) => ({ content: [{ type: 'text', text }] });

describe('normalizeMcpResult', () => {
  it('classifies an array of objects as rows with union columns', () => {
    const model = normalizeMcpResult(textResult(JSON.stringify([{ id: 1, name: 'a' }, { id: 2, extra: true }])));
    expect(model).toEqual({
      kind: 'rows',
      columns: ['id', 'name', 'extra'],
      rows: [{ id: 1, name: 'a' }, { id: 2, extra: true }],
    });
  });

  it('classifies a plain object as key/value entries', () => {
    expect(normalizeMcpResult(textResult('{"a":"1","b":"2"}'))).toEqual({
      kind: 'kv',
      entries: [{ key: 'a', value: '1' }, { key: 'b', value: '2' }],
    });
  });

  it('classifies arrays of primitives as scalars', () => {
    expect(normalizeMcpResult(textResult('["a","b"]'))).toEqual({ kind: 'scalars', values: ['a', 'b'] });
  });

  it('classifies primitive values as scalar', () => {
    expect(normalizeMcpResult(textResult('"hello"'))).toEqual({ kind: 'scalar', value: 'hello' });
    expect(normalizeMcpResult(textResult('42'))).toEqual({ kind: 'scalar', value: 42 });
    expect(normalizeMcpResult(textResult('null'))).toEqual({ kind: 'empty' });
    expect(normalizeMcpResult(textResult('[]'))).toEqual({ kind: 'empty' });
  });

  it('keeps non-JSON text as raw', () => {
    expect(normalizeMcpResult(textResult('OK'))).toEqual({ kind: 'raw', text: 'OK' });
    expect(normalizeMcpResult(textResult(''))).toEqual({ kind: 'empty' });
  });

  it('prefers structuredContent when present', () => {
    expect(normalizeMcpResult({ content: [{ type: 'text', text: 'ignored' }], structuredContent: [{ a: 1 }] })).toEqual({
      kind: 'rows',
      columns: ['a'],
      rows: [{ a: 1 }],
    });
  });

  it('throws ToolCallError with the tool message when isError is true', () => {
    expect(() => normalizeMcpResult({ isError: true, content: [{ type: 'text', text: 'syntax error' }] })).toThrow(
      ToolCallError,
    );
    expect(() => normalizeMcpResult({ isError: true, content: [] })).toThrow('工具執行失敗');
  });

  it('accepts raw values (already-unwrapped)', () => {
    expect(normalizeMcpResult(null)).toEqual({ kind: 'empty' });
    expect(normalizeMcpResult([{ a: 1 }])).toEqual({ kind: 'rows', columns: ['a'], rows: [{ a: 1 }] });
    expect(normalizeMcpResult('{"x":1}')).toEqual({ kind: 'kv', entries: [{ key: 'x', value: 1 }] });
  });

  it('parses multiple content items as rows when each is a valid JSON object (MCP Toolbox per-table format)', () => {
    const item = (name: string) => ({
      type: 'text',
      text: JSON.stringify({ object_name: name, object_details: '{}' }),
    });
    const result = normalizeMcpResult({ content: [item('users'), item('orders')] });
    expect(result).toEqual({
      kind: 'rows',
      columns: ['object_name', 'object_details'],
      rows: [
        { object_name: 'users', object_details: '{}' },
        { object_name: 'orders', object_details: '{}' },
      ],
    });
  });

  it('falls back to joined text when any content item is not valid JSON', () => {
    const result = normalizeMcpResult({
      content: [
        { type: 'text', text: '{"a":1}' },
        { type: 'text', text: 'not json' },
      ],
    });
    expect(result).toEqual({ kind: 'raw', text: '{"a":1}\nnot json' });
  });
});
