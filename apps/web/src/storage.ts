export interface HistoryEntry {
  id: string;
  at: string;
  params: Record<string, unknown>;
  ok: boolean;
  durationMs: number;
  error?: string;
}

const PREFIX = 'mcp-admin:';
const HISTORY_LIMIT = 20;
const ENV_KEY = `${PREFIX}env-selections`;

const lastParamsKey = (server: string, tool: string) => `${PREFIX}last-params:${server}:${tool}`;
const historyKey = (server: string, tool: string) => `${PREFIX}history:${server}:${tool}`;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage may be full or blocked; remembering values is best-effort.
  }
}

export function loadLastParams(server: string, tool: string): Record<string, unknown> | undefined {
  const value = read<unknown>(lastParamsKey(server, tool), undefined);
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

export function saveLastParams(server: string, tool: string, params: Record<string, unknown>): void {
  write(lastParamsKey(server, tool), params);
}

export function loadHistory(server: string, tool: string): HistoryEntry[] {
  const value = read<unknown>(historyKey(server, tool), []);
  return Array.isArray(value) ? (value as HistoryEntry[]) : [];
}

export function addHistory(
  server: string,
  tool: string,
  entry: Omit<HistoryEntry, 'id' | 'at'>,
): HistoryEntry[] {
  const full: HistoryEntry = {
    ...entry,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    at: new Date().toISOString(),
  };
  const next = [full, ...loadHistory(server, tool)].slice(0, HISTORY_LIMIT);
  write(historyKey(server, tool), next);
  return next;
}

/** Returns the saved { serverName → envName } map. */
export function loadEnvSelections(): Record<string, string> {
  return read<Record<string, string>>(ENV_KEY, {});
}

/** Saves a single server's env selection and returns the updated full map. */
export function saveEnvSelection(server: string, env: string): Record<string, string> {
  const next = { ...loadEnvSelections(), [server]: env };
  write(ENV_KEY, next);
  return next;
}
