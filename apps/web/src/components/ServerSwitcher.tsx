import { Badge, Select } from 'antd';
import type { ServerSnapshot, ServersResponse } from '@mcp-admin/core';

export type ConnStatus = 'ready' | 'connecting' | 'error' | 'offline';

interface Props {
  servers: ServerSnapshot[];
  statuses: Record<string, ConnStatus>;
  current?: string;
  onChange: (name: string) => void;
  /** env switch under the server dropdown; called with the server's own name */
  onEnvChange: (serverName: string, envName: string) => void;
}

const BADGE: Record<ConnStatus, 'success' | 'processing' | 'error' | 'default'> = {
  ready: 'success',
  connecting: 'processing',
  error: 'error',
  offline: 'default',
};

/** Server dropdown with status dots, plus an env dropdown for multi-env servers. */
export function ServerSwitcher({ servers, statuses, current, onChange, onEnvChange }: Props) {
  const currentServer = servers.find((s) => s.name === current);
  const envs = currentServer?.envs;

  return (
    <div className="server-switcher">
      <div className="sidebar-heading">MCP Server</div>
      <Select
        style={{ width: '100%' }}
        value={current}
        placeholder="選擇 server"
        onChange={onChange}
        options={servers.map((s) => ({
          value: s.name,
          label: (
            <span className="server-option">
              <Badge status={BADGE[statuses[s.name] ?? 'connecting']} />
              {s.name}
            </span>
          ),
        }))}
      />
      {envs && Object.keys(envs).length > 0 && (
        <>
          <div className="sidebar-heading env-heading">環境</div>
          <Select
            style={{ width: '100%' }}
            value={currentServer?.selectedEnv}
            placeholder="選擇環境"
            onChange={(env) => currentServer && onEnvChange(currentServer.name, env)}
            options={Object.keys(envs).map((env) => ({ value: env, label: env }))}
          />
        </>
      )}
    </div>
  );
}

export function computeStatuses(servers: ServerSnapshot[], results: { isPending: boolean; isError: boolean; isSuccess: boolean }[]): Record<string, ConnStatus> {
  const statuses: Record<string, ConnStatus> = {};
  servers.forEach((s, i) => {
    const r = results[i];
    if (s.error && s.tools.length === 0) statuses[s.name] = 'error';
    else if (r?.isSuccess) statuses[s.name] = 'ready';
    else if (r?.isError) statuses[s.name] = 'error';
    else if (r?.isPending) statuses[s.name] = 'connecting';
    else statuses[s.name] = 'offline';
  });
  return statuses;
}

export type { ServersResponse };
