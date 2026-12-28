import { useState } from 'react';
import { Button, Empty, Flex, Table, Tag, Typography } from 'antd';
import { CopyOutlined, DownloadOutlined } from '@ant-design/icons';
import type { ResultModel } from '@mcp-admin/core';
import { downloadText, toCsv } from '../utils/csv';

export function CellValue({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <span className="cell-null">NULL</span>;
  if (typeof value === 'object') {
    return <code className="cell-json">{JSON.stringify(value)}</code>;
  }
  return <span>{String(value)}</span>;
}

function compareValues(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return -1;
  if (b === null || b === undefined) return 1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b));
}

function ResultTable({ columns, rows }: { columns: string[]; rows: Record<string, unknown>[] }) {
  return (
    <Table
      size="small"
      scroll={{ x: 'max-content' }}
      rowKey={(_row, index) => String(index)}
      pagination={{ pageSize: 50, showSizeChanger: true, showTotal: (t) => `共 ${t} 筆` }}
      dataSource={rows}
      columns={columns.map((name) => ({
        title: name,
        dataIndex: name,
        key: name,
        sorter: (a: Record<string, unknown>, b: Record<string, unknown>) => compareValues(a[name], b[name]),
        render: (value: unknown) => <CellValue value={value} />,
      }))}
    />
  );
}

function KvView({ entries }: { entries: { key: string; value: unknown }[] }) {
  return (
    <Table
      size="small"
      rowKey="key"
      pagination={false}
      dataSource={entries}
      columns={[
        { title: '欄位', dataIndex: 'key', key: 'key', width: 240 },
        { title: '值', dataIndex: 'value', key: 'value', render: (v: unknown) => <CellValue value={v} /> },
      ]}
    />
  );
}

function ScalarsView({ values }: { values: unknown[] }) {
  return (
    <Table
      size="small"
      rowKey={(_row, index) => String(index)}
      pagination={values.length > 50 ? { pageSize: 50, showTotal: (t) => `共 ${t} 筆` } : false}
      dataSource={values.map((value, index) => ({ index, value }))}
      columns={[
        { title: '#', dataIndex: 'index', key: 'index', width: 80 },
        { title: '值', dataIndex: 'value', key: 'value', render: (v: unknown) => <CellValue value={v} /> },
      ]}
    />
  );
}

function resultCount(model: ResultModel): number | undefined {
  switch (model.kind) {
    case 'rows':
      return model.rows.length;
    case 'scalars':
      return model.values.length;
    case 'kv':
      return model.entries.length;
    default:
      return undefined;
  }
}

export function ResultView({ model, durationMs }: { model: ResultModel; durationMs: number }) {
  const [copied, setCopied] = useState(false);
  const count = resultCount(model);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(model, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  const downloadCsv = () => {
    if (model.kind !== 'rows') return;
    downloadText(`result-${new Date().toISOString().replace(/[:.]/g, '-')}.csv`, toCsv(model.columns, model.rows));
  };

  return (
    <div className="result-view" data-testid="result-view">
      <Flex align="center" gap={8} wrap className="result-meta">
        <Tag color="blue">耗時 {durationMs} ms</Tag>
        {count !== undefined && <Tag>{count} 筆</Tag>}
        <span className="spacer" />
        <Button size="small" icon={<CopyOutlined />} onClick={copy}>
          {copied ? '已複製' : '複製 JSON'}
        </Button>
        {model.kind === 'rows' && (
          <Button size="small" icon={<DownloadOutlined />} onClick={downloadCsv}>
            下載 CSV
          </Button>
        )}
      </Flex>

      {model.kind === 'rows' && <ResultTable columns={model.columns} rows={model.rows} />}
      {model.kind === 'kv' && <KvView entries={model.entries} />}
      {model.kind === 'scalars' && <ScalarsView values={model.values} />}
      {model.kind === 'scalar' && (
        <Typography.Paragraph className="result-scalar" copyable={{ text: String(model.value) }}>
          {String(model.value)}
        </Typography.Paragraph>
      )}
      {model.kind === 'raw' && <pre className="result-raw">{model.text}</pre>}
      {model.kind === 'empty' && <Empty description="查無結果或 key 不存在" />}
    </div>
  );
}
