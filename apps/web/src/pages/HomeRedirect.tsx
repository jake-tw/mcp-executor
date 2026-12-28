import { useEffect } from 'react';
import { Alert, Empty } from 'antd';
import { useNavigate } from 'react-router-dom';
import { useServers } from '../api/useServers';
import { firstToolName } from '../utils/tools';

/** Sends the user to the first tool of the first usable server. */
export function HomeRedirect() {
  const { data, servers, isLoading, error } = useServers();
  const navigate = useNavigate();

  useEffect(() => {
    if (!servers.length) return;
    for (const server of servers) {
      if (server.error && server.tools.length === 0) continue;
      const tool = firstToolName(server);
      if (tool) {
        navigate(`/s/${encodeURIComponent(server.name)}/t/${encodeURIComponent(tool)}`, { replace: true });
        return;
      }
    }
  }, [servers, navigate]);

  if (error) return <Alert type="error" showIcon message={(error as Error).message} />;
  if (!isLoading && data) {
    const hasTools = servers.some((s) => firstToolName(s) !== undefined);
    if (!hasTools) return <Empty description={data.error ?? '尚無可用的工具，請檢查設定檔'} />;
  }
  return <Empty description="載入中…" />;
}
