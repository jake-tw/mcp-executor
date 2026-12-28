import { useEffect } from 'react';
import { Alert, Empty } from 'antd';
import { useNavigate, useParams } from 'react-router-dom';
import { useServers } from '../api/useServers';
import { firstToolName } from '../utils/tools';

/** /s/:server — redirects to the server's first tool, or explains why there is none. */
export function ServerHome() {
  const { server: serverName } = useParams();
  const { servers, isLoading } = useServers();
  const navigate = useNavigate();
  const server = servers.find((s) => s.name === serverName);
  const firstTool = server ? firstToolName(server) : undefined;

  useEffect(() => {
    if (server && firstTool) {
      navigate(`/s/${encodeURIComponent(server.name)}/t/${encodeURIComponent(firstTool)}`, { replace: true });
    }
  }, [server, firstTool, navigate]);

  if (isLoading) return <Empty description="載入中…" />;
  if (!server) return <Alert type="warning" showIcon message={`找不到 server「${serverName ?? ''}」，請確認 mcpServers 設定。`} />;
  return <Empty description={server.error ?? '此 server 沒有可用的工具'} />;
}
