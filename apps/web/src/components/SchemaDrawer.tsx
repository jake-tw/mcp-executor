import { useEffect, useState } from 'react';
import { Alert, Button, Collapse, Drawer, Empty, Flex, Spin, Tag, Typography } from 'antd';
import { normalizeMcpResult } from '@mcp-admin/core';
import type { ServerSnapshot, ToolMeta } from '@mcp-admin/core';
import { mcpManager } from '../mcp/mcpManager';
import { describeMcpError } from '../mcp/mcpClient';
import { extractTables, type TableInfo } from '../utils/tools';

interface Props {
  open: boolean;
  onClose: () => void;
  server: ServerSnapshot;
  tool: ToolMeta | undefined;
  onPick: (identifier: string) => void;
}

/** Lists tables and columns (via mysql_list_tables) and lets the user insert identifiers. */
export function SchemaDrawer({ open, onClose, server, tool, onPick }: Props) {
  const [tables, setTables] = useState<TableInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !tool) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const callResult = await mcpManager.callTool(server, tool.name, {});
        if (!cancelled) setTables(extractTables(normalizeMcpResult(callResult)));
      } catch (e) {
        if (!cancelled) setError(describeMcpError(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, server, tool]);

  const pick = (text: string) => {
    onPick(text);
  };

  /** Quotes each dot segment so `db.table` inserts as `db`.`table`. */
  const quoteIdentifier = (name: string) => name.split('.').map((p) => `\`${p}\``).join('.');

  return (
    <Drawer title="資料表結構" width={480} open={open} onClose={onClose} destroyOnHidden>
      {!tool ? (
        <Alert type="info" showIcon message="此 server 的設定檔沒有 mysql_list_tables 工具，無法瀏覽資料表。" />
      ) : loading ? (
        <Flex justify="center" className="block-gap">
          <Spin />
        </Flex>
      ) : error ? (
        <Alert type="error" showIcon message={error} />
      ) : tables.length === 0 ? (
        <Empty description="沒有資料表" />
      ) : (
        <Collapse
          size="small"
          items={tables.map((table) => ({
            key: table.name,
            label: (
              <Flex align="center" gap={8}>
                <Typography.Text strong>{table.name}</Typography.Text>
                <Tag>{table.columns.length} 欄</Tag>
                <Button
                  type="link"
                  size="small"
                  style={{ padding: 0 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    pick(quoteIdentifier(table.name));
                  }}
                >
                  插入
                </Button>
              </Flex>
            ),
            children: (
              <Flex gap={6} wrap>
                {table.columns.length === 0 && <span className="muted">（沒有欄位資訊）</span>}
                {table.columns.map((col) => (
                  <Button key={col.name} size="small" onClick={() => pick(`\`${col.name}\``)}>
                    {col.name}
                    {col.type ? <span className="muted"> {col.type}</span> : null}
                  </Button>
                ))}
              </Flex>
            ),
          }))}
        />
      )}
    </Drawer>
  );
}
