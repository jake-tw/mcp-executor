import { describe, expect, it } from 'vitest';
import { ConfigParseError, parseConfig } from '../src/parseConfig';

const SAMPLE = `
kind: source
name: test-mysql
type: mysql
host: \${MYSQL_HOST}
port: 3306
database: app
user: root
password: super-secret-password
---
kind: source
name: test-redis
type: redis
address:
  - \${REDIS_ADDR_1}
password: redis-secret
clusterEnabled: true
---
kind: tool
name: mysql_execute_sql
type: mysql-execute-sql
source: test-mysql
description: 執行 SQL
---
kind: tool
name: redis_hget
type: redis
source: test-redis
description: 讀取 hash 欄位
commands:
  - [HGET, $key, $field]
parameters:
  - name: key
    type: string
    description: Hash key
  - name: field
    type: string
    description: 欄位
    required: false
  - name: limit
    type: integer
    default: 10
  - name: mode
    type: string
    enum: [fast, slow]
---
kind: authServices
name: ignored
---
kind: toolset
name: query-tools
tools:
  - mysql_execute_sql
  - redis_hget
`;

describe('parseConfig', () => {
  it('parses sources, tools, toolsets from a multi-document YAML', () => {
    const config = parseConfig(SAMPLE);
    expect(config.sources).toEqual([
      { name: 'test-mysql', type: 'mysql' },
      { name: 'test-redis', type: 'redis' },
    ]);
    expect(config.toolsets).toEqual([{ name: 'query-tools', tools: ['mysql_execute_sql', 'redis_hget'] }]);
    expect(config.tools.map((t) => t.name)).toEqual(['mysql_execute_sql', 'redis_hget']);
  });

  it('never leaks source connection details, passwords or env placeholders', () => {
    const json = JSON.stringify(parseConfig(SAMPLE));
    for (const secret of ['super-secret-password', 'redis-secret', 'MYSQL_HOST', 'REDIS_ADDR_1', '127.0.0.1', 'clusterEnabled']) {
      expect(json).not.toContain(secret);
    }
  });

  it('normalises parameters: required defaults to true, default makes it optional, enum allowedValues', () => {
    const [, redis] = parseConfig(SAMPLE).tools;
    expect(redis!.parameters).toEqual([
      { name: 'key', type: 'string', description: 'Hash key', required: true },
      { name: 'field', type: 'string', description: '欄位', required: false },
      { name: 'limit', type: 'integer', required: false, default: 10 },
      { name: 'mode', type: 'string', required: true, enum: ['fast', 'slow'] },
    ]);
    expect(redis!.commands).toEqual([['HGET', '$key', '$field']]);
  });

  it('keeps only whitelisted tool fields', () => {
    const yaml = `
kind: tool
name: t
type: redis
source: s
password: nope
unknownField: nope
annotations:
  readOnlyHint: true
  secretThing: x
`;
    const [tool] = parseConfig(yaml).tools;
    expect(tool).toEqual({
      name: 't',
      type: 'redis',
      source: 's',
      description: '',
      parameters: [],
      annotations: { readOnlyHint: true },
    });
    expect(JSON.stringify(tool)).not.toContain('nope');
  });

  it('throws a ConfigParseError with document index on invalid YAML', () => {
    expect(() => parseConfig('kind: tool\nname: [unclosed')).toThrow(ConfigParseError);
    try {
      parseConfig('kind: source\nname: a\ntype: mysql\n---\nkind: tool\nname: broken\n');
    } catch (e) {
      expect((e as Error).message).toContain('第 2 個文件');
    }
  });

  it('returns empty config for empty input', () => {
    expect(parseConfig('')).toEqual({ sources: [], tools: [], toolsets: [] });
    expect(parseConfig('# only a comment\n')).toEqual({ sources: [], tools: [], toolsets: [] });
  });
});
