import type { ReactNode, Ref } from 'react';
import { Button, Flex, Form, Input, InputNumber, Select, Switch } from 'antd';
import { PlayCircleOutlined } from '@ant-design/icons';
import type { FormField } from '@mcp-admin/core';
import { SqlEditor, type SqlEditorHandle } from './SqlEditor';

interface Props {
  fields: FormField[];
  values: Record<string, unknown>;
  errors: Record<string, string>;
  onChange: (name: string, value: unknown) => void;
  onSubmit: () => void;
  running?: boolean;
  disabled?: boolean;
  sqlEditorRef?: Ref<SqlEditorHandle>;
  onOpenKeyPicker?: (fieldName: string, current: string) => void;
  footerExtra?: ReactNode;
}

function controlFor(field: FormField, value: unknown, onChange: (v: unknown) => void, onOpenKeyPicker?: (name: string, current: string) => void) {
  switch (field.widget) {
    case 'number':
      return (
        <InputNumber
          style={{ width: '100%' }}
          value={typeof value === 'number' ? value : undefined}
          placeholder={field.placeholder}
          onChange={(v) => onChange(v ?? undefined)}
        />
      );
    case 'switch':
      return <Switch checked={value === true} onChange={(v) => onChange(v)} />;
    case 'select':
      return (
        <Select
          allowClear
          style={{ width: '100%' }}
          value={typeof value === 'string' && value !== '' ? value : undefined}
          options={(field.options ?? []).map((o) => ({ label: o, value: o }))}
          onChange={(v) => onChange(v)}
        />
      );
    case 'tags':
      return (
        <Select
          mode="tags"
          style={{ width: '100%' }}
          value={Array.isArray(value) ? value.map(String) : []}
          onChange={(v) => onChange(v)}
        />
      );
    case 'json':
      return (
        <Input.TextArea
          rows={4}
          value={typeof value === 'string' ? value : ''}
          placeholder="JSON"
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case 'key':
      return (
        <Input
          value={typeof value === 'string' ? value : ''}
          placeholder={field.placeholder}
          onChange={(e) => onChange(e.target.value)}
          addonAfter={
            onOpenKeyPicker ? (
              <Button type="link" size="small" style={{ padding: 0 }} onClick={() => onOpenKeyPicker(field.name, String(value ?? ''))}>
                選擇
              </Button>
            ) : undefined
          }
        />
      );
    default:
      return (
        <Input
          value={typeof value === 'string' ? value : ''}
          placeholder={field.placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      );
  }
}

/** Renders one antd control per generated FormField. */
export function DynamicForm({
  fields,
  values,
  errors,
  onChange,
  onSubmit,
  running,
  disabled,
  sqlEditorRef,
  onOpenKeyPicker,
  footerExtra,
}: Props) {
  return (
    <form
      className="dynamic-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      {fields.length === 0 && <p className="muted">此工具沒有可填參數，直接執行即可。</p>}
      {fields.map((field) => {
        const value = values[field.name];
        const setValue = (v: unknown) => onChange(field.name, v);
        return (
          <Form.Item
            key={field.name}
            label={field.label}
            required={field.required}
            help={errors[field.name] ?? field.description}
            validateStatus={errors[field.name] ? 'error' : undefined}
            className="form-field"
          >
            {field.widget === 'sql' ? (
              <SqlEditor
                ref={sqlEditorRef}
                value={typeof value === 'string' ? value : ''}
                onChange={setValue}
                onRun={onSubmit}
                placeholder={field.placeholder ?? 'SELECT * FROM ...'}
              />
            ) : (
              controlFor(field, value, setValue, onOpenKeyPicker)
            )}
          </Form.Item>
        );
      })}
      <Flex gap={8} wrap>
        <Button type="primary" htmlType="submit" icon={<PlayCircleOutlined />} loading={running} disabled={disabled}>
          執行
        </Button>
        {fields.some((f) => f.widget === 'sql') && <span className="muted hint">Ctrl / ⌘ + Enter 執行</span>}
        {footerExtra}
      </Flex>
    </form>
  );
}
