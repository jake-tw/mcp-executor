import { useMemo, useState } from 'react';
import { Input, Menu, Tag } from 'antd';
import { ApiOutlined, DatabaseOutlined, SearchOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { Link, useParams } from 'react-router-dom';
import type { ServerSnapshot } from '@mcp-admin/core';
import { groupTools } from '../utils/tools';

const sourceIcon = (type: string) => {
  const t = type.toLowerCase();
  if (t.includes('mysql') || t.includes('postgres') || t.includes('sql') || t.includes('oracle')) return <DatabaseOutlined />;
  if (t.includes('redis')) return <ThunderboltOutlined />;
  return <ApiOutlined />;
};

/** Sidebar list: tools grouped by toolset, filtered by the search box. */
export function ToolSidebar({ server }: { server: ServerSnapshot }) {
  const params = useParams();
  const [query, setQuery] = useState('');

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return groupTools(server)
      .map((g) => ({
        ...g,
        tools: q
          ? g.tools.filter((t) => t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q))
          : g.tools,
      }))
      .filter((g) => g.tools.length > 0);
  }, [server, query]);

  const sourceTypes = useMemo(() => new Map(server.sources.map((s) => [s.name, s.type])), [server.sources]);

  const items = groups.map((group) => ({
    type: 'group' as const,
    key: group.name,
    label: group.name,
    children: group.tools.map((tool) => {
      const path = `/s/${encodeURIComponent(server.name)}/t/${encodeURIComponent(tool.name)}`;
      const sourceType = sourceTypes.get(tool.source) ?? tool.type;
      return {
        key: path,
        icon: sourceIcon(sourceType),
        label: (
          <Link to={path} className="tool-link" title={tool.description}>
            <span className="tool-name">{tool.name}</span>
            <Tag className="tool-tag">{sourceType}</Tag>
          </Link>
        ),
      };
    }),
  }));

  return (
    <div className="tool-sidebar">
      <Input
        allowClear
        prefix={<SearchOutlined />}
        placeholder="搜尋工具"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="tool-search"
      />
      {items.length === 0 ? (
        <p className="muted sidebar-empty">沒有符合的工具</p>
      ) : (
        <Menu
          mode="inline"
          inlineIndent={16}
          selectedKeys={params.tool ? [`/s/${params.server}/t/${params.tool}`] : []}
          items={items}
          className="tool-menu"
        />
      )}
      <div className="sidebar-foot muted">{server.tools.length} 個工具</div>
    </div>
  );
}
