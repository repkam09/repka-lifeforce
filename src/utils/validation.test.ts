import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Context } from "koa";
import type { SupabaseClient } from "@supabase/supabase-js";
import { validateAdminAuth, validateAuth, validateStaticAuth } from "./validation";

type CtxInput = { headers?: Record<string, string>; query?: Record<string, string>; cookie?: string };

function ctx({ headers = {}, query = {}, cookie }: CtxInput = {}): Context {
  return {
    headers,
    query,
    cookies: { get: (name: string) => (name === "repka-lifeforce-session" ? cookie : undefined) },
  } as unknown as Context;
}

function fakeSupabase(users: Record<string, string>) {
  const getUser = vi.fn(async (token: string) =>
    users[token]
      ? { data: { user: { id: users[token] } }, error: null }
      : { data: { user: null }, error: { message: "invalid token" } },
  );
  return { client: { auth: { getUser } } as unknown as SupabaseClient, getUser };
}

describe("validateStaticAuth", () => {
  beforeEach(() => {
    vi.stubEnv("LIFEFORCE_AUTH_TOKEN", "static-token");
  });

  it("accepts the token as a query parameter", async () => {
    expect(await validateStaticAuth(ctx({ query: { token: "static-token" } }))).toBe(true);
  });

  it("accepts a Bearer token in the authorization header", async () => {
    expect(await validateStaticAuth(ctx({ headers: { authorization: "Bearer static-token" } }))).toBe(true);
  });

  it("rejects a wrong or missing token", async () => {
    expect(await validateStaticAuth(ctx({ headers: { authorization: "Bearer wrong" } }))).toBe(false);
    expect(await validateStaticAuth(ctx())).toBe(false);
  });
});

describe("validateAuth", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("returns false without calling Supabase when no token is present", async () => {
    const { client, getUser } = fakeSupabase({});
    expect(await validateAuth(client, ctx())).toBe(false);
    expect(getUser).not.toHaveBeenCalled();
  });

  it("returns the user for a valid session cookie", async () => {
    const { client } = fakeSupabase({ "cookie-token": "user-1" });
    const result = await validateAuth(client, ctx({ cookie: "cookie-token" }));
    expect(result).toMatchObject({ token: "cookie-token", user: { id: "user-1" }, cached: false });
  });

  it("prefers the authorization header over the query and cookie", async () => {
    const { client, getUser } = fakeSupabase({ "header-token": "user-2" });
    await validateAuth(
      client,
      ctx({ cookie: "cookie-token", query: { token: "query-token" }, headers: { authorization: "Bearer header-token" } }),
    );
    expect(getUser).toHaveBeenCalledWith("header-token");
  });

  it("returns false when Supabase rejects the token", async () => {
    const { client } = fakeSupabase({});
    expect(await validateAuth(client, ctx({ query: { token: "bad" } }))).toBe(false);
  });
});

describe("validateAdminAuth", () => {
  beforeEach(() => {
    vi.stubEnv("LIFEFORCE_ADMIN_UUIDS", "admin-1, admin-2");
  });

  it("accepts a user listed in LIFEFORCE_ADMIN_UUIDS", async () => {
    const { client } = fakeSupabase({ t: "admin-2" });
    expect(await validateAdminAuth(client, ctx({ query: { token: "t" } }))).toMatchObject({ user: { id: "admin-2" } });
  });

  it("rejects a valid user who is not an admin", async () => {
    const { client } = fakeSupabase({ t: "someone-else" });
    expect(await validateAdminAuth(client, ctx({ query: { token: "t" } }))).toBe(false);
  });
});
