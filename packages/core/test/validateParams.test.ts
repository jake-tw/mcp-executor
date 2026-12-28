import { describe, expect, it } from 'vitest';
import type { FormField } from '../src/types';
import { validateParams } from '../src/validateParams';

const fields: FormField[] = [
  { name: 'key', label: 'Key', type: 'string', required: true, widget: 'key' },
  { name: 'count', label: 'Count', type: 'integer', required: false, widget: 'number' },
  { name: 'flag', label: 'Flag', type: 'boolean', required: false, widget: 'switch' },
  { name: 'mode', label: 'Mode', type: 'string', required: false, widget: 'select', options: ['a', 'b'] },
  { name: 'tags', label: 'Tags', type: 'array', required: false, widget: 'tags' },
];

describe('validateParams', () => {
  it('accepts valid values', () => {
    expect(validateParams(fields, { key: 'user:1', count: 5, flag: true, mode: 'a', tags: ['x'] })).toEqual({});
  });

  it('requires non-empty values for required fields', () => {
    expect(validateParams(fields, {})).toEqual({ key: '此欄位必填' });
    expect(validateParams(fields, { key: '   ' })).toEqual({ key: '此欄位必填' });
    expect(validateParams(fields, { key: null })).toEqual({ key: '此欄位必填' });
  });

  it('rejects wrong types and invalid enum options', () => {
    expect(validateParams(fields, { key: 1 as never })).toEqual({ key: '必須是文字' });
    expect(validateParams(fields, { key: 'k', count: 1.5 })).toEqual({ count: '必須是整數' });
    expect(validateParams(fields, { key: 'k', count: 'abc' as never })).toEqual({ count: '必須是數字' });
    expect(validateParams(fields, { key: 'k', mode: 'z' })).toEqual({ mode: '不在允許的選項中' });
    expect(validateParams(fields, { key: 'k', tags: 'x' as never })).toEqual({ tags: '必須是陣列' });
  });

  it('empty optional values are ignored', () => {
    expect(validateParams(fields, { key: 'k', count: undefined, mode: '' })).toEqual({});
  });
});
