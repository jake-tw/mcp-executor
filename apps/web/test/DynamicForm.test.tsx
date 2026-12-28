import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { FormField } from '@mcp-admin/core';
import { DynamicForm } from '../src/components/DynamicForm';

const fields: FormField[] = [
  { name: 'key', label: 'Key', type: 'string', required: true, widget: 'key', placeholder: '例如 user:1' },
  { name: 'count', label: 'Count', type: 'integer', required: false, widget: 'number' },
  { name: 'pattern', label: 'Key pattern', type: 'string', required: false, widget: 'pattern', defaultValue: '*' },
];

describe('DynamicForm', () => {
  it('renders generated fields with labels, help text and errors', () => {
    render(
      <DynamicForm
        fields={fields}
        values={{ count: '' }}
        errors={{ key: '此欄位必填' }}
        onChange={() => {}}
        onSubmit={() => {}}
      />,
    );
    expect(screen.getByText('Key')).toBeInTheDocument();
    expect(screen.getByText('Count')).toBeInTheDocument();
    expect(screen.getByText('此欄位必填')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /執行/ })).toBeInTheDocument();
  });

  it('reports edits and submits', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onSubmit = vi.fn();
    render(<DynamicForm fields={fields} values={{ key: '' }} errors={{}} onChange={onChange} onSubmit={onSubmit} />);
    await user.type(screen.getByPlaceholderText('例如 user:1'), 'a');
    expect(onChange).toHaveBeenCalledWith('key', 'a');
    await user.click(screen.getByRole('button', { name: /執行/ }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('opens the key picker from a key field', async () => {
    const user = userEvent.setup();
    const onOpenKeyPicker = vi.fn();
    render(
      <DynamicForm
        fields={fields}
        values={{ key: 'user:1' }}
        errors={{}}
        onChange={() => {}}
        onSubmit={() => {}}
        onOpenKeyPicker={onOpenKeyPicker}
      />,
    );
    await user.click(screen.getByRole('button', { name: '選擇' }));
    expect(onOpenKeyPicker).toHaveBeenCalledWith('key', 'user:1');
  });

  it('tells the user when a tool has no parameters', () => {
    render(<DynamicForm fields={[]} values={{}} errors={{}} onChange={() => {}} onSubmit={() => {}} />);
    expect(screen.getByText('此工具沒有可填參數，直接執行即可。')).toBeInTheDocument();
  });
});
