import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Context } from "koa";
import { hasValidAuth } from "./LifeforcePlugin";

function ctx(headers: Record<string, string> = {}, query: Record<string, string> = {}): Context {
  return { headers, query } as unknown as Context;
}

describe("hasValidAuth", () => {
  beforeEach(() => {
    vi.stubEnv("LIFEFORCE_AUTH_TOKEN", "secret-token");
  });

  it("accepts the token in the repka-verify header", () => {
    expect(hasValidAuth(ctx({ "repka-verify": "secret-token" }))).toBe(true);
  });

  it("accepts the raw token in the authorization header", () => {
    expect(hasValidAuth(ctx({ authorization: "secret-token" }))).toBe(true);
  });

  it("accepts the token as a query parameter", () => {
    expect(hasValidAuth(ctx({}, { token: "secret-token" }))).toBe(true);
  });

  it("rejects a wrong token", () => {
    expect(hasValidAuth(ctx({ "repka-verify": "nope" }, { token: "nope" }))).toBe(false);
  });

  it("rejects a request with no token", () => {
    expect(hasValidAuth(ctx())).toBe(false);
  });

  // Plugin routes compare the header as-is; only validateStaticAuth strips "Bearer ".
  it("does not strip a Bearer prefix", () => {
    expect(hasValidAuth(ctx({ authorization: "Bearer secret-token" }))).toBe(false);
  });
});
