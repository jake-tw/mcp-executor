import { useEffect, useState } from 'react';
import { Alert, Button, Drawer, Flex, Input, List, Spin, Typography } from 'antd';
import { normalizeMcpResult } from '@mcp-admin/core';
import type { ServerSnapshot, ToolMeta } from '@mcp-admin/core';
import { mcpManager } from '../mcp/mcpManager';
import { describeMcpError } from '../mcp/mcpClient';
import { extractKeys } from '../utils/tools';

interface Props {
  open: boolean;
  onClose: () => void;
  server: ServerSnapshot;
  tools: ToolMeta[];
  onPick: (key: string) => void;
  initialPattern?: string;
}

/** Drawer that lists Redis keys via redis_scan (preferred) or redis_keys. */
export function KeyPicker({ open, onClose, server, tools, onPick, initialPattern }: Props) {
  const scanTool = tools.find((t) => t.commands?.[0]?.[0]?.toUpperCase() === 'SCAN');
  const keysTool = tools.find((t) => t.commands?.[0]?.[0]?.toUpperCase() === 'KEYS');
  const pickerTool = scanTool ?? keysTool;

  const [pattern, setPattern] = useState(initialPattern || '*');
  const [keys, setKeys] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    if (open) {
      setPattern(initialPattern || '*');
      setKeys([]);
      setError(null);
      setSearched(false);
    }
  }, [open, initialPattern]);

  const search = async () => {
    if (!pickerTool) return;
    setLoading(true);
    setError(null);
    try {
      const args = scanTool ? { cursor: '0', pattern, count: '100' } : { pattern };
      const callResult = await mcpManager.callTool(server, pickerTool.name, args);
      setKeys(extractKeys(normalizeMcpResult(callResult)));
      setSearched(true);
    } catch (e) {
      setError(describeMcpError(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Drawer
      title="選擇 Redis key"
      width={480}
      open={open}
      onClose={onClose}
      destroyOnHidden
    >
      {!pickerTool ? (
        <Alert type="info" showIcon message="此 server 的設定檔沒有 redis_scan 或 redis_keys 工具，無法列出 key。" />
      ) : (
        <>
          <Flex gap={8} className="picker-bar">
            <Input
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              placeholder="Key pattern，例如 user:*"
              onPressEnter={() => void search()}
            />
            <Button type="primary" loading={loading} onClick={() => void search()}>
              查詢
            </Button>
          </Flex>
          <Typography.Paragraph type="secondary" className="hint">
            使用 {pickerTool.name} 取得{scanTool ? '前 100 個' : ''}符合的 key。
          </Typography.Paragraph>
          {error && <Alert type="error" showIcon message={error} className="block-gap" />}
          {loading ? (
            <Flex justify="center" className="block-gap">
              <Spin />
            </Flex>
          ) : (
            <List
              size="small"
              bordered
              locale={{ emptyText: searched ? '沒有符合的 key' : '輸入 pattern 後按查詢' }}
              dataSource={keys}
              renderItem={(key) => (
                <List.Item
                  actions={[
                    <Button
                      key="pick"
                      type="link"
                      size="small"
                      onClick={() => {
                        onPick(key);
                        onClose();
                      }}
                    >
                      選取
                    </Button>,
                  ]}
                >
                  <Typography.Text code>{key}</Typography.Text>
                </List.Item>
              )}
            />
          )}
        </>
      )}
    </Drawer>
  );
}
