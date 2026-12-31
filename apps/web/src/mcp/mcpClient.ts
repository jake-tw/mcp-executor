import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { McpToolSchema, ServerSnapshot } from '@mcp-admin/core';

export interface McpConnection {
  listTools(): Promise<McpToolSchema[]>;
  callTool(name: string, args: Record<string, unknown>): Promise<unknown>;
  close(): Promise<void>;
}

export const REQUEST_TIMEOUT_MS = 30_000;

/**
 * The browser only talks to the same-origin proxy (`/m/<server>/...`), which
 * forwards to the real MCP server URL. This avoids CORS preflights for the
 * Authorization header; the browser still sends the header itself.
 */
/**
 * Returns the same-origin proxy path for a server.
 * When the server has a selected env, the proxy key includes the env name
 * (`/m/<server>-<env>/...`) so each env gets its own Vite/Nginx proxy entry.
 */
export function proxyUrl(server: Pick<ServerSnapshot, 'name' | 'url' | 'selectedEnv'>): string {
  if (!server.url) throw new Error('MCP server URL 未設定（空值），請確認 mcpServers.json 設定正確');
  const path = new URL(server.url).pathname;
  const prefix = server.selectedEnv
    ? `${encodeURIComponent(server.name)}-${encodeURIComponent(server.selectedEnv)}`
    : encodeURIComponent(server.name);
  return `/m/${prefix}${path}`;
}

/** Key identifying a connection; changes when the URL, headers or YAML version change. */
export function connectionKey(server: Pick<ServerSnapshot, 'name' | 'url' | 'version' | 'headers'>): string {
  return JSON.stringify([server.name, server.url, server.version, server.headers]);
}

export function describeMcpError(e: unknown): string {
  const code = (e as { code?: unknown } | null)?.code;
  const message = e instanceof Error ? e.message : String(e);
  if (code === 401 || /\b401\b|unauthorized/i.test(message)) {
    return '認證失敗（401）：Bearer token 無效或未設定';
  }
  if (code === 403 || /\b403\b|forbidden/i.test(message)) return '沒有權限存取此 MCP server（403）';
  if (code === 404 || /\b404\b/.test(message)) return '找不到 MCP 端點（404），請確認 server 網址與 proxy 設定';
  if (/invalid url|url.*未設定|url.*空值/i.test(message)) return `設定錯誤：${message}`;
  if (/failed to fetch|networkerror|fetch failed|load failed/i.test(message)) {
    return '無法連線到 MCP server，請確認服務已啟動';
  }
  if (/timed? ?out|timeout/i.test(message)) return 'MCP server 回應逾時（30 秒）';
  return message || '未知錯誤';
}

export function isSessionError(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  const message = (e instanceof Error ? e.message : String(e)).toLowerCase();
  if (code === 401 || code === 403) return false;
  if (code === 400 || code === 404) return true;
  return /session|connection closed|not connected|fetch failed|failed to fetch|networkerror/.test(message);
}

function withTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timeout after ${REQUEST_TIMEOUT_MS}ms`)), REQUEST_TIMEOUT_MS);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

/** Opens an MCP streamable-HTTP session and lists tools. */
export async function openConnection(
  server: Pick<ServerSnapshot, 'name' | 'url' | 'headers' | 'selectedEnv'>,
  origin: string = window.location.origin,
): Promise<McpConnection> {
  const client = new Client({ name: 'mcp-admin-web', version: '0.1.0' });
  const transport = new StreamableHTTPClientTransport(new URL(proxyUrl(server), origin), {
    requestInit: { headers: server.headers },
  });
  await withTimeout(client.connect(transport), 'connect');

  return {
    async listTools() {
      const res = await withTimeout(client.listTools(), 'tools/list');
      return res.tools as McpToolSchema[];
    },
    async callTool(name, args) {
      return withTimeout(client.callTool({ name, arguments: args }), 'tools/call');
    },
    async close() {
      await client.close();
    },
  };
}
