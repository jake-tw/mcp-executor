import type { McpJsonSchemaProperty, McpToolSchema, ParamMeta, ParamType, ToolMeta } from './types';

function schemaType(prop: McpJsonSchemaProperty): ParamType | undefined {
  const raw = Array.isArray(prop.type) ? prop.type.find((t) => t !== 'null') : prop.type;
  switch (raw) {
    case 'integer':
      return 'integer';
    case 'number':
      return 'number';
    case 'boolean':
      return 'boolean';
    case 'array':
      return 'array';
    case 'object':
      return 'object';
    case 'string':
      return 'string';
    default:
      return undefined;
  }
}

function toParam(name: string, prop: McpJsonSchemaProperty, required: boolean): ParamMeta {
  const param: ParamMeta = { name, type: schemaType(prop) ?? 'string', required };
  if (typeof prop.description === 'string' && prop.description !== '') param.description = prop.description;
  if (prop.default !== undefined) param.default = prop.default;
  if (Array.isArray(prop.enum) && prop.enum.length > 0) param.enum = prop.enum.map(String);
  return param;
}

/**
 * Merges the YAML tool declaration with the authoritative parameter schema
 * returned by MCP `tools/list`. YAML keeps the ordering of declared parameters;
 * parameters that only exist in the MCP schema (e.g. `sql`) are placed first.
 */
export function mergeToolSchema(tool: ToolMeta, mcpTool: McpToolSchema | undefined): ParamMeta[] {
  const yamlParams = tool.parameters;
  const props = mcpTool?.inputSchema?.properties;
  if (!props) return yamlParams.map((p) => ({ ...p }));

  const requiredList = mcpTool?.inputSchema?.required;
  const requiredKnown = Array.isArray(requiredList);
  const requiredSet = new Set(requiredList ?? []);

  const extra: ParamMeta[] = [];
  for (const [name, prop] of Object.entries(props)) {
    if (yamlParams.some((p) => p.name === name)) continue;
    extra.push(toParam(name, prop, requiredKnown && requiredSet.has(name)));
  }

  const merged = yamlParams.map((p): ParamMeta => {
    const prop = props[p.name];
    if (!prop) return { ...p };
    const fromSchema = toParam(p.name, prop, requiredKnown ? requiredSet.has(p.name) : p.required);
    return {
      ...p,
      type: fromSchema.type,
      required: fromSchema.required,
      description: p.description ?? fromSchema.description,
      default: p.default ?? fromSchema.default,
      enum: p.enum ?? fromSchema.enum,
    };
  });

  return [...extra, ...merged];
}
