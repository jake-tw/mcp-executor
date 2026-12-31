import type { ResultModel, ServerSnapshot, ToolMeta, ToolsetMeta } from '@mcp-admin/core';

export interface ToolGroup {
  name: string;
  tools: ToolMeta[];
}

/** Groups tools by toolset; tools not referenced by any toolset go to "其他工具". */
export function groupTools(server: Pick<ServerSnapshot, 'tools' | 'toolsets'>): ToolGroup[] {
  const byName = new Map(server.tools.map((t) => [t.name, t]));
  const used = new Set<string>();
  const groups: ToolGroup[] = [];

  for (const toolset of server.toolsets as ToolsetMeta[]) {
    const tools: ToolMeta[] = [];
    for (const name of toolset.tools) {
      const tool = byName.get(name);
      if (tool && !used.has(name)) {
        used.add(name);
        tools.push(tool);
      }
    }
    if (tools.length > 0) groups.push({ name: toolset.name, tools });
  }

  const rest = server.tools.filter((t) => !used.has(t.name));
  if (rest.length > 0) groups.push({ name: '其他工具', tools: rest });
  return groups;
}

/** First tool to open for a server: first toolset's first tool, else any tool. */
export function firstToolName(server: Pick<ServerSnapshot, 'tools' | 'toolsets'>): string | undefined {
  return groupTools(server)[0]?.tools[0]?.name;
}

export function sourceTypeOf(server: Pick<ServerSnapshot, 'sources' | 'tools'>, tool: ToolMeta): string {
  return server.sources.find((s) => s.name === tool.source)?.type ?? tool.type;
}

export interface TableColumnInfo {
  name: string;
  type?: string;
}

export interface TableInfo {
  name: string;
  columns: TableColumnInfo[];
}

const str = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined);

function toColumns(raw: unknown): TableColumnInfo[] {
  if (!Array.isArray(raw)) return [];
  const columns: TableColumnInfo[] = [];
  for (const item of raw) {
    if (typeof item === 'string') {
      columns.push({ name: item });
      continue;
    }
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      const o = item as Record<string, unknown>;
      const name = str(o.name) ?? str(o.column_name) ?? str(o.Field) ?? str(o.column);
      if (!name) continue;
      const type = str(o.type) ?? str(o.column_type) ?? str(o.data_type) ?? str(o.Type);
      columns.push(type ? { name, type } : { name });
    }
  }
  return columns;
}

function tablesFromRows(rows: Record<string, unknown>[]): TableInfo[] {
  const tables: TableInfo[] = [];
  const index = new Map<string, TableInfo>();
  const get = (name: string): TableInfo => {
    const found = index.get(name);
    if (found) return found;
    const info: TableInfo = { name, columns: [] };
    index.set(name, info);
    tables.push(info);
    return info;
  };

  for (const row of rows) {
    let tableName = str(row.table_name) ?? str(row.TABLE_NAME) ?? str(row.table) ?? str(row.name) ?? str(row.object_name);
    // Fallback for MySQL `SHOW TABLES`, whose column name is the dynamic
    // `Tables_in_<dbname>` key none of the names above can match.
    if (!tableName) {
      const lone = Object.values(row).find((v) => typeof v === 'string' && v !== '');
      if (lone !== undefined && Object.values(row).filter((v) => v !== null && v !== undefined).length === 1) {
        tableName = lone as string;
      }
    }
    if (tableName) {
      const schemaName = str(row.schema_name) ?? str(row.table_schema) ?? str(row.TABLE_SCHEMA);
      const displayName = schemaName ? `${schemaName}.${tableName}` : tableName;
      const info = get(displayName);
      // MCP Toolbox format: columns are in a double-serialised `object_details` string.
      let rawCols: unknown = row.columns ?? row.fields ?? row.cols;
      if (!Array.isArray(rawCols) && typeof row.object_details === 'string') {
        try {
          const d = JSON.parse(row.object_details) as { columns?: unknown[] };
          if (Array.isArray(d.columns)) {
            // Sort by ordinal_position so columns appear in DB-defined order.
            rawCols = [...d.columns].sort((a, b) => {
              const pos = (v: unknown) =>
                v && typeof v === 'object' && !Array.isArray(v) && typeof (v as Record<string, unknown>).ordinal_position === 'number'
                  ? ((v as Record<string, unknown>).ordinal_position as number)
                  : Infinity;
              return pos(a) - pos(b);
            });
          }
        } catch { /* ignore malformed object_details */ }
      }
      const cols = toColumns(rawCols);
      for (const c of cols) {
        if (!info.columns.some((x) => x.name === c.name)) info.columns.push(c);
      }
      // Flat shape: one column per row with a column_name key.
      const colName = str(row.column_name) ?? str(row.COLUMN_NAME);
      if (colName && !info.columns.some((x) => x.name === colName)) {
        const type = str(row.column_type) ?? str(row.COLUMN_TYPE) ?? str(row.data_type);
        info.columns.push(type ? { name: colName, type } : { name: colName });
      }
    } else {
      const colName = str(row.column_name) ?? str(row.COLUMN_NAME) ?? str(row.column);
      if (colName) get('(未命名)').columns.push({ name: colName, type: str(row.column_type) ?? undefined });
    }
  }
  return tables;
}

/** Best-effort extraction of tables/columns from a mysql-list-tables result. */
export function extractTables(model: ResultModel): TableInfo[] {
  switch (model.kind) {
    case 'rows':
      return tablesFromRows(model.rows);
    case 'kv': {
      if (model.entries.length === 1 && Array.isArray(model.entries[0]!.value)) {
        const value = model.entries[0]!.value as unknown[];
        if (value.every((v) => v && typeof v === 'object' && !Array.isArray(v))) {
          return tablesFromRows(value as Record<string, unknown>[]);
        }
        return value.map((v) => ({ name: String(v), columns: [] }));
      }
      return model.entries.map((e) => ({ name: e.key, columns: toColumns(e.value) }));
    }
    case 'scalars':
      return model.values.map((v) => ({ name: typeof v === 'string' ? v : JSON.stringify(v), columns: [] }));
    case 'scalar':
      return typeof model.value === 'string' ? [{ name: model.value, columns: [] }] : [];
    default:
      return [];
  }
}

/** Best-effort extraction of key names from a redis_scan / redis_keys result. */
export function extractKeys(model: ResultModel): string[] {
  const flatten = (values: unknown[]): string[] => {
    const out: string[] = [];
    for (const v of values) {
      if (Array.isArray(v)) out.push(...flatten(v));
      else if (typeof v === 'string') out.push(v);
      else if (typeof v === 'number') out.push(String(v));
    }
    return out;
  };
  switch (model.kind) {
    case 'scalars':
      return flatten(model.values);
    case 'rows': {
      const keys: string[] = [];
      for (const row of model.rows) {
        const v = row.key ?? row.name ?? Object.values(row)[0];
        if (typeof v === 'string') keys.push(v);
      }
      return keys;
    }
    case 'kv':
      return model.entries.map((e) => e.key);
    case 'scalar':
      return typeof model.value === 'string' ? [model.value] : [];
    default:
      return [];
  }
}
