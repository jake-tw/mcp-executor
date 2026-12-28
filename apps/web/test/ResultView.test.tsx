import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ResultView } from '../src/components/ResultView';

describe('ResultView', () => {
  it('renders row results as a table with NULL styling and meta', () => {
    render(
      <ResultView
        durationMs={12}
        model={{ kind: 'rows', columns: ['id', 'name'], rows: [{ id: 1, name: 'a' }, { id: 2, name: null }] }}
      />,
    );
    expect(screen.getAllByText('id').length).toBeGreaterThan(0);
    expect(screen.getAllByText('name').length).toBeGreaterThan(0);
    expect(screen.getAllByText('1').length).toBeGreaterThan(0);
    expect(screen.getByText('NULL')).toBeInTheDocument();
    expect(screen.getByText('耗時 12 ms')).toBeInTheDocument();
    expect(screen.getByText('2 筆')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /下載 CSV/ })).toBeInTheDocument();
  });

  it('renders key/value results', () => {
    render(<ResultView durationMs={1} model={{ kind: 'kv', entries: [{ key: 'field', value: 'value-1' }] }} />);
    expect(screen.getByText('field')).toBeInTheDocument();
    expect(screen.getByText('value-1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /下載 CSV/ })).not.toBeInTheDocument();
  });

  it('renders scalar lists and single scalar values', () => {
    const { rerender } = render(<ResultView durationMs={1} model={{ kind: 'scalars', values: ['k1', 'k2'] }} />);
    expect(screen.getByText('k1')).toBeInTheDocument();
    expect(screen.getByText('k2')).toBeInTheDocument();
    rerender(<ResultView durationMs={1} model={{ kind: 'scalar', value: 42 }} />);
    expect(screen.getByText('42')).toBeInTheDocument();
  });

  it('renders empty and raw results', () => {
    const { rerender } = render(<ResultView durationMs={1} model={{ kind: 'empty' }} />);
    expect(screen.getByText('查無結果或 key 不存在')).toBeInTheDocument();
    rerender(<ResultView durationMs={1} model={{ kind: 'raw', text: 'OK' }} />);
    expect(screen.getByText('OK')).toBeInTheDocument();
  });
});
