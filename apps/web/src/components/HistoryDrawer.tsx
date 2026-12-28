import { Button, Drawer, Flex, List, Tag, Typography } from 'antd';
import type { HistoryEntry } from '../storage';

interface Props {
  open: boolean;
  onClose: () => void;
  entries: HistoryEntry[];
  onRestore: (entry: HistoryEntry) => void;
}

export function HistoryDrawer({ open, onClose, entries, onRestore }: Props) {
  return (
    <Drawer title="查詢紀錄" width={480} open={open} onClose={onClose} destroyOnHidden>
      <List
        size="small"
        bordered
        locale={{ emptyText: '還沒有查詢紀錄' }}
        dataSource={entries}
        renderItem={(entry) => (
          <List.Item
            actions={[
              <Button key="restore" type="link" size="small" onClick={() => onRestore(entry)}>
                帶入參數
              </Button>,
            ]}
          >
            <div className="history-item">
              <Flex gap={6} wrap align="center">
                <Tag color={entry.ok ? 'success' : 'error'}>{entry.ok ? '成功' : '失敗'}</Tag>
                <span className="muted">{new Date(entry.at).toLocaleString()}</span>
                <span className="muted">{entry.durationMs} ms</span>
              </Flex>
              <Typography.Paragraph code className="history-params" ellipsis={{ rows: 3, expandable: true }}>
                {JSON.stringify(entry.params)}
              </Typography.Paragraph>
              {entry.error && <Typography.Text type="danger">{entry.error}</Typography.Text>}
            </div>
          </List.Item>
        )}
      />
    </Drawer>
  );
}
