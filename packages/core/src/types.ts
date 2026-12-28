export type ParamType = 'string' | 'integer' | 'number' | 'boolean' | 'array' | 'object';

export interface ParamMeta {
  name: string;
  type: ParamType;
  description?: string;
  required: boolean;
  default?: unknown;
  enum?: string[];
}

export interface ToolAnnotations {
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
  idempotentHint?: boolean;
  openWorldHint?: boolean;
}

export interface ToolMeta {
  name: string;
  type: string;
  source: string;
  description: string;
  parameters: ParamMeta[];
  commands?: string[][];
  annotations?: ToolAnnotations;
}

export interface SourceMeta {
  name: string;
  type: string;
}

export interface ToolsetMeta {
  name: string;
  tools: string[];
}

export interface ParsedConfig {
  sources: SourceMeta[];
  tools: ToolMeta[];
  toolsets: ToolsetMeta[];
}

/** A server entry as configured in the Claude-style mcpServers file. */
export interface ServerConfig {
  name: string;
  url: string;
  headers: Record<string, string>;
}

export interface ServerSnapshot {
  name: string;
  url: string;
  headers: Record<string, string>;
  /** Available environments keyed by name, each holding the MCP server URL. */
  envs?: Record<string, string>;
  /** Currently selected environment name (one of the keys in `envs`). */
  selectedEnv?: string;
  version: string;
  loadedAt: string;
  sources: SourceMeta[];
  toolsets: ToolsetMeta[];
  tools: ToolMeta[];
  error?: string;
}

export interface ServersResponse {
  servers: ServerSnapshot[];
  error?: string;
}

/** The subset of MCP tools/list output that we consume. */
export interface McpJsonSchemaProperty {
  type?: string | string[];
  description?: string;
  enum?: unknown[];
  default?: unknown;
  items?: unknown;
}

export interface McpToolSchema {
  name: string;
  description?: string;
  inputSchema?: {
    type?: string;
    properties?: Record<string, McpJsonSchemaProperty>;
    required?: string[];
  };
}

export type Widget = 'text' | 'number' | 'switch' | 'select' | 'tags' | 'sql' | 'key' | 'pattern' | 'json';

export interface FormField {
  name: string;
  label: string;
  type: ParamType;
  required: boolean;
  defaultValue?: unknown;
  description?: string;
  widget: Widget;
  options?: string[];
  placeholder?: string;
}

export type ResultModel =
  | { kind: 'rows'; columns: string[]; rows: Record<string, unknown>[] }
  | { kind: 'kv'; entries: { key: string; value: unknown }[] }
  | { kind: 'scalars'; values: unknown[] }
  | { kind: 'scalar'; value: unknown }
  | { kind: 'empty' }
  | { kind: 'raw'; text: string };
