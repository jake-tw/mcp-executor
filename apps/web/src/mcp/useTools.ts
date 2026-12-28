import { useQueries, useQuery } from '@tanstack/react-query';
import type { ServerSnapshot } from '@mcp-admin/core';
import { mcpManager } from './mcpManager';

const toolsKey = (server: Pick<ServerSnapshot, 'name' | 'url' | 'version' | 'headers' | 'selectedEnv'>) =>
  ['mcpTools', server.name, server.url, server.version, server.headers] as const;

/** tools/list for one server; a failure means the connection status is "error". */
export function useServerTools(server: ServerSnapshot | undefined) {
  return useQuery({
    queryKey: server ? toolsKey(server) : ['mcpTools', 'none'],
    queryFn: () => mcpManager.toolsFor(server!),
    enabled: Boolean(server),
    retry: false,
    staleTime: Infinity,
  });
}

/** tools/list (and thus connection status) for every configured server. */
export function useAllServerTools(servers: ServerSnapshot[]) {
  return useQueries({
    queries: servers.map((server) => ({
      queryKey: toolsKey(server),
      queryFn: () => mcpManager.toolsFor(server),
      enabled: !(server.error && server.tools.length === 0),
      retry: false,
      staleTime: Infinity,
    })),
  });
}
