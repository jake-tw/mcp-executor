/// <reference types="vitest/config" />
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';

const webRoot = import.meta.dirname;
const repoRoot = resolve(webRoot, '../..');

/**
 * Dev proxy entries for /m/<server>/ (flat url) and /m/<server>-<env>/
 * (multi-env), each forwarded to the MCP server URL with the prefix stripped.
 * The browser still sends Authorization itself.
 */
function buildProxy(): Record<string, ProxyOptions> {
  const candidates = [
    resolve(webRoot, 'public/config/mcpServers.json'),
    resolve(repoRoot, 'examples/mcpServers.json'),
  ];
  const serversFile = candidates.find((p) => existsSync(p));
  const proxy: Record<string, ProxyOptions> = {};
  if (!serversFile) return proxy;

  const addEntry = (prefix: string, rawUrl: string) => {
    let target: URL;
    try {
      target = new URL(rawUrl.replace(/\$\{[^}]+\}/g, 'x'));
    } catch {
      return;
    }
    proxy[prefix] = {
      target: target.origin,
      changeOrigin: true,
      rewrite: (path) => path.slice(prefix.length) || '/',
      configure: (p) => {
        p.on('error', (err: Error) => console.error(`[proxy ${prefix}]`, err.message));
      },
    };
  };

  try {
    const parsed = JSON.parse(readFileSync(serversFile, 'utf8')) as {
      mcpServers?: Record<string, { url?: string; envs?: Record<string, string> }>;
    };
    for (const [name, entry] of Object.entries(parsed.mcpServers ?? {})) {
      if (entry?.envs && Object.keys(entry.envs).length > 0) {
        for (const [env, url] of Object.entries(entry.envs)) {
          if (url) addEntry(`/m/${name}-${env}`, url);
        }
      } else if (entry?.url) {
        addEntry(`/m/${name}`, entry.url);
      }
    }
  } catch (e) {
    console.warn(`無法解析 mcpServers 設定檔 ${serversFile}: ${(e as Error).message}`);
  }
  return proxy;
}

export default defineConfig({
  plugins: [react()],
  // .env lives at the repo root (MCP token etc.); load env from there.
  envDir: repoRoot,
  server: {
    port: 5173,
    proxy: buildProxy(),
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./test/setup.ts'],
    globals: false,
  },
});
