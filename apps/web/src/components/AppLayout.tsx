import { Alert, Layout, Spin } from 'antd';
import { Outlet, useNavigate, useParams } from 'react-router-dom';
import { useServers } from '../api/useServers';
import { useAllServerTools } from '../mcp/useTools';
import { firstToolName } from '../utils/tools';
import { computeStatuses, ServerSwitcher } from './ServerSwitcher';
import { ToolSidebar } from './ToolSidebar';

/** App shell: server switcher + tool sidebar on the left, routed page on the right. */
export function AppLayout() {
  const { data, servers, isLoading, error, setEnv } = useServers();
  const navigate = useNavigate();
  const params = useParams();
  const toolQueries = useAllServerTools(servers);
  const statuses = computeStatuses(servers, toolQueries);
  const currentServer = servers.find((s) => s.name === params.server);

  return (
    <Layout className="app-layout">
      <Layout.Sider width={320} theme="light" className="app-sider">
        {isLoading ? (
          <div className="center-pad">
            <Spin />
          </div>
        ) : (
          <>
            <ServerSwitcher
              servers={servers}
              statuses={statuses}
              current={currentServer?.name}
              onChange={(name) => {
                const target = servers.find((s) => s.name === name);
                const tool = target ? firstToolName(target) : undefined;
                if (target && tool) navigate(`/s/${encodeURIComponent(name)}/t/${encodeURIComponent(tool)}`);
                else navigate(`/s/${encodeURIComponent(name)}`);
              }}
              onEnvChange={setEnv}
            />
            {currentServer && <ToolSidebar key={currentServer.name} server={currentServer} />}
          </>
        )}
      </Layout.Sider>
      <Layout.Content className="app-content">
        {error && <Alert type="error" showIcon message={(error as Error).message} className="block-gap" />}
        {data?.error && <Alert type="error" showIcon message={data.error} className="block-gap" />}
        <Outlet />
      </Layout.Content>
    </Layout>
  );
}
