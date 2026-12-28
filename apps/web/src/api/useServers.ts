import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchServers } from './configClient';
import { loadEnvSelections, saveEnvSelection } from '../storage';

export const SERVERS_QUERY_KEY = ['servers'] as const;

/**
 * Server list plus per-server env switching. The env selection lives in
 * localStorage and is applied by re-running fetchServers with the selection,
 * so a changed URL flows into the MCP connection key and triggers reconnect.
 */
export function useServers() {
  const [envSelections, setEnvSelections] = useState<Record<string, string>>(() => loadEnvSelections());

  const query = useQuery({
    queryKey: [...SERVERS_QUERY_KEY, envSelections],
    queryFn: () => fetchServers(envSelections),
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });

  const servers = useMemo(() => query.data?.servers ?? [], [query.data]);

  const setEnv = (serverName: string, envName: string) => {
    setEnvSelections(saveEnvSelection(serverName, envName));
  };

  return { ...query, servers, setEnv };
}
