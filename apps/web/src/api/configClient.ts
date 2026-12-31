import { parseConfig } from '@mcp-admin/core';
import type { ServerSnapshot, ServersResponse } from '@mcp-admin/core';

interface McpServerEntry {
  headers?: Record<string, string>;
  /** Flat URL (no-env mode, kept for backward compat). */
  url?: string;
  /** Multi-env mode: { envName: url }. Takes precedence over url. */
  envs?: Record<string, string>;
}

interface McpServersFile {
  mcpServers?: Record<string, McpServerEntry>;
}

/** Content hash (djb2) so a changed tools.yaml forces a tools/list refresh. */
function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** Replaces ${VAR} with import.meta.env.VITE_VAR (falling back to import.meta.env.VAR). */
function expandVars(value: string): string {
  return value.replace(/\$\{([^}]+)\}/g, (_m, name: string) => {
    const env = import.meta.env as Record<string, string | undefined>;
    return env[`VITE_${name}`] ?? env[name] ?? '';
  });
}

/**
 * Static config loading: /config/mcpServers.json plus one tools.yaml per server.
 * Both live under apps/web/public/config/ (gitignored) and are served as plain files.
 *
 * @param envSelections  per-server override: { serverName → envName }.
 *                       Defaults to the first key in `envs` for each server.
 */
export async function fetchServers(
  envSelections: Record<string, string> = {},
): Promise<ServersResponse> {
  let file: McpServersFile;
  try {
    const res = await fetch('/config/mcpServers.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    file = (await res.json()) as McpServersFile;
  } catch (e) {
    return {
      servers: [],
      error: `無法讀取 /config/mcpServers.json：${(e as Error).message}。請將設定放於 public/config/（見 examples/）`,
    };
  }

  const servers = await Promise.all(
    Object.entries(file.mcpServers ?? {}).map(async ([name, entry]): Promise<ServerSnapshot> => {
      // Build env map (always normalised; single-url mode becomes { '': url }).
      const envs: Record<string, string> | undefined = entry.envs
        ? Object.fromEntries(Object.entries(entry.envs).map(([k, v]) => [k, expandVars(v)]))
        : undefined;

      const envKeys = envs ? Object.keys(envs) : [];
      const firstEnvKey = envKeys[0];
      // A stale localStorage selection (env renamed/removed in the config file)
      // must not produce an empty URL; fall back to the first configured env.
      const savedEnv = envSelections[name];
      const selectedEnv = envs
        ? (savedEnv !== undefined && envKeys.includes(savedEnv) ? savedEnv : (firstEnvKey ?? ''))
        : undefined;
      const url = envs
        ? (envs[selectedEnv ?? ''] ?? '')
        : expandVars(entry.url ?? '');
      const urlError = url && /^https?:\/\//i.test(url) ? undefined : `此 server 的 URL 無效（${url || '空值'}），請檢查 mcpServers.json`;

      const headers: Record<string, string> = {};
      for (const [k, v] of Object.entries(entry.headers ?? {})) headers[k] = expandVars(v);

      let yamlText = '';
      let error: string | undefined = urlError;
      try {
        const res = await fetch(`/config/servers/${encodeURIComponent(name)}/tools.yaml`, { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        yamlText = await res.text();
      } catch (e) {
        error = `無法讀取 tools.yaml：${(e as Error).message}`;
      }

      let parsed: ReturnType<typeof parseConfig> | undefined;
      try {
        parsed = parseConfig(yamlText);
      } catch (e) {
        error = `${error ? `${error}；` : ''}YAML 解析失敗：${(e as Error).message}`;
      }

      return {
        name,
        url,
        headers,
        ...(envs ? { envs, selectedEnv } : {}),
        version: hash(`${url}\n${yamlText}`),
        loadedAt: new Date().toISOString(),
        sources: parsed?.sources ?? [],
        toolsets: parsed?.toolsets ?? [],
        tools: parsed?.tools ?? [],
        ...(error ? { error } : {}),
      };
    }),
  );

  return { servers };
}
