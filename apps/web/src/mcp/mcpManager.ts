import type { McpToolSchema, ServerSnapshot } from '@mcp-admin/core';
import { connectionKey, isSessionError, openConnection, type McpConnection } from './mcpClient';

type ServerRef = Pick<ServerSnapshot, 'name' | 'url' | 'version' | 'headers' | 'selectedEnv'>;

interface Entry {
  key: string;
  connection: McpConnection;
  tools: McpToolSchema[];
}

type Opener = (server: ServerRef) => Promise<McpConnection>;

/**
 * Keeps one MCP session per server, caches its tools/list result and
 * reconnects when the connection key changes or the session expires.
 */
export class McpManager {
  private entries = new Map<string, Entry>();
  private pending = new Map<string, Promise<Entry>>();

  constructor(private readonly opener: Opener = openConnection) {}

  toolsFor(server: ServerRef): Promise<McpToolSchema[]> {
    return this.ensure(server).then((entry) => entry.tools);
  }

  async callTool(server: ServerRef, toolName: string, args: Record<string, unknown>): Promise<unknown> {
    const entry = await this.ensure(server);
    try {
      return await entry.connection.callTool(toolName, args);
    } catch (e) {
      if (!isSessionError(e)) throw e;
      // Session likely expired: reconnect once and retry.
      this.invalidate(server.name);
      const fresh = await this.ensure(server);
      return fresh.connection.callTool(toolName, args);
    }
  }

  invalidate(name: string): void {
    const entry = this.entries.get(name);
    if (entry) void entry.connection.close().catch(() => {});
    this.entries.delete(name);
  }

  reset(): void {
    for (const entry of this.entries.values()) void entry.connection.close().catch(() => {});
    this.entries.clear();
    this.pending.clear();
  }

  private ensure(server: ServerRef): Promise<Entry> {
    const key = connectionKey(server);
    const existing = this.entries.get(server.name);
    if (existing && existing.key === key) return Promise.resolve(existing);

    const inflight = this.pending.get(key);
    if (inflight) return inflight;

    if (existing) this.invalidate(server.name);

    const promise = (async () => {
      const connection = await this.opener(server);
      try {
        const tools = await connection.listTools();
        const entry: Entry = { key, connection, tools };
        this.entries.set(server.name, entry);
        return entry;
      } catch (e) {
        void connection.close().catch(() => {});
        throw e;
      }
    })().finally(() => {
      this.pending.delete(key);
    });

    this.pending.set(key, promise);
    return promise;
  }
}

export const mcpManager = new McpManager();
