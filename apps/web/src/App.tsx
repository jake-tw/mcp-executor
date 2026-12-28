import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App as AntdApp, ConfigProvider } from 'antd';
import zhTW from 'antd/locale/zh_TW';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { HomeRedirect } from './pages/HomeRedirect';
import { QueryPage } from './pages/QueryPage';
import { ServerHome } from './pages/ServerHome';

export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

export function App() {
  return (
    <ConfigProvider locale={zhTW}>
      <AntdApp>
        <QueryClientProvider client={queryClient}>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<AppLayout />}>
                <Route index element={<HomeRedirect />} />
                <Route path="s/:server" element={<ServerHome />} />
                <Route path="s/:server/t/:tool" element={<QueryPage />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </QueryClientProvider>
      </AntdApp>
    </ConfigProvider>
  );
}
