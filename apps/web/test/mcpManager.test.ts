import { describe, expect, it, vi } from 'vitest';
import { McpManager } from '../src/mcp/mcpManager';
import type { McpConnection } from '../src/mcp/mcpClient';

const server = (version = 'v1') => ({
  name: 'alpha',
  url: 'http://127.0.0.1:19500/mcp/query-tools',
  version,
  headers: { Authorization: 'Bearer test' },
});

function fakeConnection(overrides: Partial<McpConnection> = {}): McpConnection {
  return {
    listTools: vi.fn(async () => [{ name: 'redis_get' }]),
    callTool: vi.fn(async () => ({ content: [{ type: 'text', text: '1' }] })),
    close: vi.fn(async () => {}),
    ...overrides,
  };
}

describe('McpManager', () => {
  it('reuses one connection and tools list for the same server version', async () => {
    const conn = fakeConnection();
    const opener = vi.fn(async () => conn);
    const manager = new McpManager(opener);
    await manager.toolsFor(server());
    await manager.toolsFor(server());
    expect(opener).toHaveBeenCalledTimes(1);
    expect(conn.listTools).toHaveBeenCalledTimes(1);
  });

  it('reconnects when the server version changes', async () => {
    const first = fakeConnection();
    const second = fakeConnection();
    const opener = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    const manager = new McpManager(opener);
    await manager.toolsFor(server('v1'));
    await manager.toolsFor(server('v2'));
    expect(opener).toHaveBeenCalledTimes(2);
    expect(first.close).toHaveBeenCalled();
  });

  it('deduplicates concurrent connection attempts', async () => {
    const opener = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 5));
      return fakeConnection();
    });
    const manager = new McpManager(opener);
    const [a, b] = await Promise.all([manager.toolsFor(server()), manager.toolsFor(server())]);
    expect(a).toBe(b);
    expect(opener).toHaveBeenCalledTimes(1);
  });

  it('retries once when the session expired', async () => {
    const expired = Object.assign(new Error('session expired'), { code: 404 });
    const first = fakeConnection({ callTool: vi.fn().mockRejectedValue(expired) });
    const second = fakeConnection();
    const opener = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    const manager = new McpManager(opener);
    const result = await manager.callTool(server(), 'redis_get', { key: 'a' });
    expect(result).toEqual({ content: [{ type: 'text', text: '1' }] });
    expect(opener).toHaveBeenCalledTimes(2);
    expect(second.callTool).toHaveBeenCalledWith('redis_get', { key: 'a' });
  });

  it('does not retry authentication errors or tool errors', async () => {
    const unauthorized = Object.assign(new Error('Unauthorized'), { code: 401 });
    const first = fakeConnection({ callTool: vi.fn().mockRejectedValue(unauthorized) });
    const opener = vi.fn(async () => first);
    const manager = new McpManager(opener);
    await expect(manager.callTool(server(), 'redis_get', { key: 'a' })).rejects.toThrow('Unauthorized');
    expect(opener).toHaveBeenCalledTimes(1);
  });
});
