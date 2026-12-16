import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import Koa from "koa";
import KoaRouter from "koa-router";
import KoaBodyParser from "koa-bodyparser";
import type { PrismaClient } from "@prisma/client";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { LifeforcePlugin, LifeforePluginConfiguration } from "../../src/utils/LifeforcePlugin";

export type TestServer = {
  /** Base URL of the running server, e.g. http://127.0.0.1:12345 */
  url: string;
  close: () => Promise<void>;
};

type PluginClass = new (input: LifeforePluginConfiguration) => LifeforcePlugin;

/**
 * Starts a real Koa server on a random local port with the same body parser and router setup as
 * src/lifeforce.ts, and the given plugins registered. Supabase and MCP default to empty stubs; pass
 * real fakes in `deps` for plugins that use them.
 */
export async function startTestServer(
  plugins: PluginClass[],
  deps: { prisma: PrismaClient; supabase?: SupabaseClient; mcp?: McpServer },
): Promise<TestServer> {
  const app = new Koa();
  app.use(KoaBodyParser());

  const router = new KoaRouter();
  for (const Plugin of plugins) {
    const plugin = new Plugin({
      router,
      prisma: deps.prisma,
      supabase: deps.supabase ?? ({} as SupabaseClient),
      mcp: deps.mcp ?? ({} as McpServer),
    });
    await plugin.init();
  }

  app.use(router.routes());
  app.use(router.allowedMethods());

  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}
