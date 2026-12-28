export type SqlCheck = { ok: true } | { ok: false; reason: string };

const ALLOWED_START = new Set(['SELECT', 'SHOW', 'DESCRIBE', 'DESC', 'EXPLAIN', 'WITH']);
const FORBIDDEN = [
  'INSERT',
  'UPDATE',
  'DELETE',
  'REPLACE',
  'DROP',
  'ALTER',
  'CREATE',
  'TRUNCATE',
  'RENAME',
  'GRANT',
  'REVOKE',
  'SET',
  'LOCK',
  'UNLOCK',
  'CALL',
  'HANDLER',
  'LOAD',
  'INTO',
  'OUTFILE',
  'DUMPFILE',
];

/**
 * Strips SQL comments and the contents of quoted strings, so keyword checks
 * only see real tokens. Replaces quoted content with an empty literal.
 */
function stripCommentsAndStrings(sql: string): string {
  let out = '';
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i]!;
    const next = sql[i + 1];
    if (ch === '-' && next === '-') {
      while (i < sql.length && sql[i] !== '\n') i++;
      continue;
    }
    if (ch === '#') {
      while (i < sql.length && sql[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < sql.length && !(sql[i] === '*' && sql[i + 1] === '/')) i++;
      i += 2;
      out += ' ';
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      i++;
      while (i < sql.length) {
        if (sql[i] === '\\') {
          i += 2;
          continue;
        }
        if (sql[i] === quote) {
          if (sql[i + 1] === quote) {
            i += 2;
            continue;
          }
          i++;
          break;
        }
        i++;
      }
      out += ' ';
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

/**
 * Advisory client-side guard that blocks obviously non-read-only SQL.
 * NOT a security boundary: the database account must be read-only.
 */
export function checkSqlReadOnly(sql: string): SqlCheck {
  const cleaned = stripCommentsAndStrings(sql).trim();
  if (cleaned === '') return { ok: false, reason: '請輸入 SQL' };

  const statements = cleaned
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s !== '');
  if (statements.length > 1) return { ok: false, reason: '一次只能執行一個語句（不允許多個語句）' };

  const first = statements[0]!.replace(/^[\s(]+/, '').match(/^[A-Za-z]+/)?.[0]?.toUpperCase() ?? '';
  if (!ALLOWED_START.has(first)) {
    return { ok: false, reason: `僅允許唯讀查詢（SELECT / SHOW / DESCRIBE / EXPLAIN），此語句以 ${first || '?'} 開頭` };
  }
  const words = statements[0]!.toUpperCase().match(/[A-Z_]+/g) ?? [];
  const hit = words.find((w) => FORBIDDEN.includes(w));
  if (hit) return { ok: false, reason: `僅允許唯讀查詢，偵測到不允許的關鍵字 ${hit}` };
  return { ok: true };
}
