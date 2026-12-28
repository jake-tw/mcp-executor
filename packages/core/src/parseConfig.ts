import { parseAllDocuments } from 'yaml';
import type {
  ParamMeta,
  ParamType,
  ParsedConfig,
  SourceMeta,
  ToolAnnotations,
  ToolMeta,
  ToolsetMeta,
} from './types';

export class ConfigParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigParseError';
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const asString = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);

function normalizeType(v: unknown): ParamType {
  switch (asString(v).toLowerCase()) {
    case 'integer':
    case 'int':
      return 'integer';
    case 'number':
    case 'float':
    case 'double':
      return 'number';
    case 'boolean':
    case 'bool':
      return 'boolean';
    case 'array':
      return 'array';
    case 'object':
      return 'object';
    default:
      return 'string';
  }
}

function parseParam(raw: unknown, docIndex: number): ParamMeta {
  if (!isRecord(raw) || typeof raw.name !== 'string' || raw.name === '') {
    throw new ConfigParseError(`第 ${docIndex} 個文件的 parameter 缺少 name`);
  }
  const param: ParamMeta = {
    name: raw.name,
    type: normalizeType(raw.type),
    required: raw.required === undefined ? raw.default === undefined : raw.required === true,
  };
  if (typeof raw.description === 'string') param.description = raw.description;
  if (raw.default !== undefined) param.default = raw.default;
  const allowed = Array.isArray(raw.enum) ? raw.enum : Array.isArray(raw.allowedValues) ? raw.allowedValues : undefined;
  if (allowed && allowed.length > 0) param.enum = allowed.map(String);
  return param;
}

function parseCommands(raw: unknown): string[][] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const cmds = raw
    .filter(Array.isArray)
    .map((cmd) => (cmd as unknown[]).map((token) => String(token)))
    .filter((cmd) => cmd.length > 0);
  return cmds.length > 0 ? cmds : undefined;
}

function parseAnnotations(raw: unknown): ToolAnnotations | undefined {
  if (!isRecord(raw)) return undefined;
  const ann: ToolAnnotations = {};
  for (const key of ['readOnlyHint', 'destructiveHint', 'idempotentHint', 'openWorldHint'] as const) {
    if (typeof raw[key] === 'boolean') ann[key] = raw[key];
  }
  return Object.keys(ann).length > 0 ? ann : undefined;
}

function parseTool(raw: Record<string, unknown>, docIndex: number): ToolMeta {
  if (typeof raw.name !== 'string' || raw.name === '' || typeof raw.type !== 'string' || raw.type === '') {
    throw new ConfigParseError(`第 ${docIndex} 個文件的工具缺少 name 或 type`);
  }
  const tool: ToolMeta = {
    name: raw.name,
    type: raw.type,
    source: asString(raw.source),
    description: asString(raw.description),
    parameters: Array.isArray(raw.parameters) ? raw.parameters.map((p) => parseParam(p, docIndex)) : [],
  };
  const commands = parseCommands(raw.commands);
  if (commands) tool.commands = commands;
  const annotations = parseAnnotations(raw.annotations);
  if (annotations) tool.annotations = annotations;
  return tool;
}

/**
 * Parses one MCP Toolbox YAML file (multi-document) into a sanitised config.
 * Only whitelisted fields leave this function: source connection details,
 * passwords and env placeholders are never included.
 */
export function parseConfig(yamlText: string): ParsedConfig {
  const sources: SourceMeta[] = [];
  const tools: ToolMeta[] = [];
  const toolsets: ToolsetMeta[] = [];

  const docs = parseAllDocuments(yamlText);
  docs.forEach((doc, i) => {
    const docIndex = i + 1;
    if (doc.errors.length > 0) {
      throw new ConfigParseError(`第 ${docIndex} 個文件格式錯誤: ${doc.errors[0]!.message}`);
    }
    const value: unknown = doc.toJS();
    if (!isRecord(value) || value.kind === undefined) return;

    switch (value.kind) {
      case 'source':
        if (typeof value.name === 'string' && typeof value.type === 'string') {
          sources.push({ name: value.name, type: value.type });
        }
        break;
      case 'tool':
        tools.push(parseTool(value, docIndex));
        break;
      case 'toolset':
        if (typeof value.name === 'string') {
          toolsets.push({
            name: value.name,
            tools: Array.isArray(value.tools) ? value.tools.filter((t): t is string => typeof t === 'string') : [],
          });
        }
        break;
      default:
        // Unknown kinds (authServices, ...) are ignored.
        break;
    }
  });

  return { sources, tools, toolsets };
}
