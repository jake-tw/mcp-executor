import { describe, expect, it } from 'vitest';
import { checkSqlReadOnly } from '../src/sqlGuard';

describe('checkSqlReadOnly', () => {
  it.each([
    'SELECT * FROM users',
    '  select id from users where name = "delete"',
    'SELECT * FROM `update`',
    "(SELECT 1) UNION (SELECT 2)",
    'SHOW TABLES',
    'DESCRIBE users',
    'EXPLAIN SELECT * FROM users',
    'WITH x AS (SELECT 1) SELECT * FROM x',
    "SELECT * FROM users -- ; DROP TABLE users",
    '/* delete */ SELECT 1;',
    'SELECT 1 # drop table x',
  ])('allows read-only SQL: %s', (sql) => {
    expect(checkSqlReadOnly(sql)).toEqual({ ok: true });
  });

  it.each([
    ['UPDATE users SET a = 1', 'UPDATE'],
    ['SELECT * FROM users; DROP TABLE users', '多個語句'],
    ['SELECT * FROM users INTO OUTFILE "/tmp/x"', 'INTO'],
    ['WITH x AS (SELECT 1) DELETE FROM users', 'DELETE'],
    ['CREATE TABLE x (id int)', 'CREATE'],
    ['SET @a = 1', 'SET'],
    ['CALL proc()', 'CALL'],
    ['SELECT 1; SELECT 2', '多個語句'],
  ])('rejects write or multi-statement SQL: %s', (sql, keyword) => {
    const res = checkSqlReadOnly(sql);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toContain(keyword);
  });

  it('rejects empty SQL', () => {
    const res = checkSqlReadOnly('   ');
    expect(res.ok).toBe(false);
  });
});
