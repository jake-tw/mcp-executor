import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Card, Empty, Flex, Space, Tag, Typography } from 'antd';
import { HistoryOutlined, TableOutlined } from '@ant-design/icons';
import { useParams } from 'react-router-dom';
import {
  buildFormSchema,
  checkSqlReadOnly,
  normalizeMcpResult,
  ToolCallError,
  validateParams,
  type FormField,
  type ResultModel,
} from '@mcp-admin/core';
import { useServers } from '../api/useServers';
import { useServerTools } from '../mcp/useTools';
import { mcpManager } from '../mcp/mcpManager';
import { describeMcpError } from '../mcp/mcpClient';
import { DynamicForm } from '../components/DynamicForm';
import { HistoryDrawer } from '../components/HistoryDrawer';
import { KeyPicker } from '../components/KeyPicker';
import { ResultView } from '../components/ResultView';
import { SchemaDrawer } from '../components/SchemaDrawer';
import type { SqlEditorHandle } from '../components/SqlEditor';
import { addHistory, loadHistory, loadLastParams, saveLastParams, type HistoryEntry } from '../storage';
import { sourceTypeOf } from '../utils/tools';

interface RunState {
  model: ResultModel;
  durationMs: number;
}

function initialValues(fields: FormField[], serverName: string, toolName: string): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const f of fields) {
    if (f.defaultValue !== undefined) values[f.name] = f.defaultValue;
  }
  const saved = loadLastParams(serverName, toolName);
  if (saved) {
    for (const f of fields) {
      if (saved[f.name] !== undefined && saved[f.name] !== null) values[f.name] = saved[f.name];
    }
  }
  return values;
}

const isBlank = (v: unknown) =>
  v === undefined || v === null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0);

function buildArgs(fields: FormField[], values: Record<string, unknown>): Record<string, unknown> {
  const args: Record<string, unknown> = {};
  for (const f of fields) {
    const v = values[f.name];
    if (isBlank(v)) continue;
    if (f.widget === 'json' && typeof v === 'string') {
      args[f.name] = JSON.parse(v);
    } else if (f.widget === 'tags') {
      args[f.name] = v;
    } else {
      args[f.name] = v;
    }
  }
  return args;
}

export function QueryPage() {
  const { server: serverName, tool: toolName } = useParams();
  const { servers, isLoading: serversLoading } = useServers();
  const server = servers.find((s) => s.name === serverName);
  const tool = server?.tools.find((t) => t.name === toolName);
  const toolsQuery = useServerTools(server);
  const mcpTool = toolsQuery.data?.find((t) => t.name === toolName);
  const mcpToolDescription = toolsQuery.data ? mcpTool?.description : undefined;

  const fields = useMemo(() => (tool ? buildFormSchema(tool, mcpTool) : []), [tool, mcpTool]);
  const cacheKey = `${serverName ?? ''}:${toolName ?? ''}`;
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [run, setRun] = useState<RunState | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [records, setRecords] = useState<HistoryEntry[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [schemaOpen, setSchemaOpen] = useState(false);
  const [keyPicker, setKeyPicker] = useState<{ field: string; pattern?: string } | null>(null);
  const sqlRef = useRef<SqlEditorHandle>(null);
  const loadedKey = useRef<string>('');

  // Reset form when the tool (or its parameter schema) changes.
  useEffect(() => {
    if (!tool || loadedKey.current === cacheKey) return;
    loadedKey.current = cacheKey;
    setValues(initialValues(fields, serverName ?? '', toolName ?? ''));
    setErrors({});
    setRun(null);
    setRunError(null);
    setRecords(loadHistory(serverName ?? '', toolName ?? ''));
  }, [cacheKey, fields, serverName, toolName, tool]);

  // When MCP schema arrives after the first render, fill in defaults for new fields.
  useEffect(() => {
    if (loadedKey.current !== cacheKey) return;
    setValues((prev) => {
      let changed = false;
      const next = { ...prev };
      const saved = loadLastParams(serverName ?? '', toolName ?? '');
      for (const f of fields) {
        if (next[f.name] === undefined) {
          const v = saved?.[f.name] ?? f.defaultValue;
          if (v !== undefined) {
            next[f.name] = v;
            changed = true;
          }
        }
      }
      return changed ? next : prev;
    });
  }, [cacheKey, fields, serverName, toolName]);

  const handleChange = useCallback((name: string, value: unknown) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }, []);

  const submit = useCallback(async () => {
    if (!server || !tool || running) return;
    const nextErrors = validateParams(fields, values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setRunError('請修正表單欄位後再執行');
      return;
    }

    if (tool.type === 'mysql-execute-sql') {
      const check = checkSqlReadOnly(String(values.sql ?? ''));
      if (!check.ok) {
        setRunError(check.reason);
        return;
      }
    }

    let args: Record<string, unknown>;
    try {
      args = buildArgs(fields, values);
    } catch (e) {
      setRunError(`參數格式錯誤：${(e as Error).message}`);
      return;
    }

    setRunning(true);
    setRunError(null);
    setRun(null);
    saveLastParams(server.name, tool.name, values);
    const started = performance.now();
    const duration = () => Math.round(performance.now() - started);
    try {
      const callResult = await mcpManager.callTool(server, tool.name, args);
      const model = normalizeMcpResult(callResult);
      const ms = duration();
      setRun({ model, durationMs: ms });
      setRecords(addHistory(server.name, tool.name, { params: args, ok: true, durationMs: ms }));
    } catch (e) {
      const ms = duration();
      const message = e instanceof ToolCallError ? e.message : describeMcpError(e);
      setRunError(message);
      setRecords(addHistory(server.name, tool.name, { params: args, ok: false, durationMs: ms, error: message }));
    } finally {
      setRunning(false);
    }
  }, [server, tool, running, fields, values]);

  if (serversLoading) return <div className="center-pad"><Empty description="載入設定中…" /></div>;
  if (!server) {
    return <Alert type="warning" showIcon message={`找不到 server「${serverName ?? ''}」，請確認 mcpServers 設定。`} />;
  }
  if (!tool) {
    return (
      <Empty description={`找不到工具「${toolName ?? ''}」`}>
        {server.tools[0] && (
          <Typography.Link href={`/s/${encodeURIComponent(server.name)}/t/${encodeURIComponent(server.tools[0].name)}`}>
            前往 {server.tools[0].name}
          </Typography.Link>
        )}
      </Empty>
    );
  }

  const listTablesTool = server.tools.find((t) => t.type === 'mysql-list-tables' && t.source === tool.source);
  const isSqlTool = tool.type === 'mysql-execute-sql';
  const keyField = fields.find((f) => f.widget === 'key');
  const patternField = fields.find((f) => f.widget === 'pattern');

  return (
    <div className="query-page">
      <Flex justify="space-between" align="start" wrap gap={8}>
        <div>
          <Typography.Title level={3} className="tool-title">
            {tool.name}
          </Typography.Title>
          <Space size={6} wrap>
            <Tag color="geekblue">{sourceTypeOf(server, tool)}</Tag>
            <Tag>{tool.type}</Tag>
            <span className="muted">來源：{tool.source || '—'}</span>
          </Space>
          {(mcpToolDescription || tool.description) && (
            <Typography.Paragraph className="tool-desc">{mcpToolDescription || tool.description}</Typography.Paragraph>
          )}
        </div>
        <Space wrap>
          {isSqlTool && (
            <Button icon={<TableOutlined />} onClick={() => setSchemaOpen(true)}>
              資料表
            </Button>
          )}
          <Button icon={<HistoryOutlined />} onClick={() => setHistoryOpen(true)}>
            查詢紀錄
          </Button>
        </Space>
      </Flex>

      {server.error && <Alert type="warning" showIcon message={`此 server 的設定檔有問題，目前顯示的是上一版內容：${server.error}`} className="block-gap" />}
      {toolsQuery.isError && (
        <Alert
          type="warning"
          showIcon
          message="無法連線到 MCP server"
          description={describeMcpError(toolsQuery.error)}
          className="block-gap"
        />
      )}

      <Card size="small" className="query-card">
        <DynamicForm
          fields={fields}
          values={values}
          errors={errors}
          onChange={handleChange}
          onSubmit={() => void submit()}
          running={running}
          disabled={toolsQuery.isError}
          sqlEditorRef={sqlRef}
          onOpenKeyPicker={(field) => setKeyPicker({ field, pattern: String(values[patternField?.name ?? ''] ?? '*') })}
        />
      </Card>

      {runError && <Alert type="error" showIcon message={runError} className="block-gap" />}

      {run && (
        <Card size="small" className="result-card" title="結果">
          <ResultView model={run.model} durationMs={run.durationMs} />
        </Card>
      )}

      <KeyPicker
        open={Boolean(keyPicker) && Boolean(keyField)}
        onClose={() => setKeyPicker(null)}
        server={server}
        tools={server.tools}
        initialPattern={keyPicker?.pattern}
        onPick={(key) => {
          if (!keyPicker) return;
          const field = keyPicker.field;
          setValues((prev) => ({ ...prev, [field]: key }));
          setErrors((prev) => {
            const next = { ...prev };
            delete next[field];
            return next;
          });
        }}
      />

      <SchemaDrawer
        open={schemaOpen}
        onClose={() => setSchemaOpen(false)}
        server={server}
        tool={listTablesTool}
        onPick={(identifier) => {
          if (sqlRef.current) sqlRef.current.insert(identifier);
          else handleChange('sql', `${String(values.sql ?? '')} ${identifier}`.trim());
        }}
      />

      <HistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        entries={records}
        onRestore={(entry) => {
          setValues((prev) => {
            const next = { ...prev };
            for (const f of fields) {
              if (f.name in entry.params) next[f.name] = entry.params[f.name];
            }
            return next;
          });
          setErrors({});
          setHistoryOpen(false);
        }}
      />
    </div>
  );
}
