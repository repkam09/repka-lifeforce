import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDatabase, type TestDatabase } from "../../tests/helpers/database";
import { startTestServer, type TestServer } from "../../tests/helpers/server";
import { sendAdminNotification } from "../utils/notification";
import { MediaRequests } from "./requests";

vi.mock("../utils/notification", () => ({
  sendAdminNotification: vi.fn(async () => undefined),
}));

const TOKEN = "test-token";

describe("MediaRequests API", () => {
  let testDb: TestDatabase;
  let server: TestServer;

  const api = (path: string, init: RequestInit = {}) =>
    fetch(`${server.url}${path}`, {
      ...init,
      headers: { "content-type": "application/json", "repka-verify": TOKEN, ...init.headers },
    });

  const create = async (body: Record<string, unknown>) => {
    const res = await api("/api/requests", { method: "POST", body: JSON.stringify(body) });
    expect(res.status).toBe(201);
    return (await res.json()).data;
  };

  beforeAll(async () => {
    testDb = await createTestDatabase();
    server = await startTestServer([MediaRequests], { prisma: testDb.prisma });
  });

  beforeEach(async () => {
    vi.stubEnv("LIFEFORCE_AUTH_TOKEN", TOKEN);
    vi.mocked(sendAdminNotification).mockClear();
    await testDb.reset();
  });

  afterAll(async () => {
    await server?.close();
    await testDb?.cleanup();
  });

  it("requires the auth token on every route", async () => {
    const unauthenticated = { headers: { "repka-verify": "wrong" } };
    expect((await api("/api/requests", unauthenticated)).status).toBe(401);
    expect((await api("/api/requests", { ...unauthenticated, method: "POST", body: "{}" })).status).toBe(401);
    expect((await api("/api/requests/x", unauthenticated)).status).toBe(401);
    expect((await api("/api/requests/x", { ...unauthenticated, method: "DELETE" })).status).toBe(401);
  });

  it("creates a request with defaults, stores it and notifies the admin", async () => {
    const record = await create({
      type: "ebook",
      title: "  Dune  ",
      author: "Frank Herbert",
      details: "",
      requestedBy: "Alice",
    });

    expect(record).toMatchObject({
      type: "ebook",
      title: "Dune",
      author: "Frank Herbert",
      details: null,
      requestedBy: "Alice",
      source: "manual",
      status: "open",
    });
    expect(await testDb.prisma.mediaRequest.count()).toBe(1);

    expect(sendAdminNotification).toHaveBeenCalledTimes(1);
    const message = vi.mocked(sendAdminNotification).mock.calls[0][0];
    expect(message).toContain("Title: Dune");
    expect(message).toContain("Requested by: Alice (manual)");
  });

  it("escapes Telegram Markdown characters in the notification", async () => {
    await create({ type: "ebook", title: "my_book *special*", requestedBy: "Bob" });
    const message = vi.mocked(sendAdminNotification).mock.calls[0][0];
    expect(message).toContain("Title: my\\_book \\*special\\*");
  });

  it("rejects an invalid body with field errors and stores nothing", async () => {
    const res = await api("/api/requests", {
      method: "POST",
      body: JSON.stringify({ type: "podcast", title: "", sourceUrl: "not a url" }),
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("Bad Request");
    expect(Object.keys(body.issues.fieldErrors)).toEqual(
      expect.arrayContaining(["type", "title", "sourceUrl", "requestedBy"]),
    );
    expect(await testDb.prisma.mediaRequest.count()).toBe(0);
    expect(sendAdminNotification).not.toHaveBeenCalled();
  });

  it("lists open requests by default and filters by status and type", async () => {
    await create({ type: "ebook", title: "A", requestedBy: "Alice" });
    await create({ type: "ebook", title: "B", requestedBy: "Alice" });
    await create({ type: "audiobook", title: "C", requestedBy: "Alice" });
    const second = await testDb.prisma.mediaRequest.findFirstOrThrow({ where: { title: "B" } });
    await api(`/api/requests/${second.id}`, { method: "PATCH", body: JSON.stringify({ status: "done" }) });

    const titles = async (query: string) =>
      ((await (await api(`/api/requests${query}`)).json()).data as { title: string }[]).map((r) => r.title).sort();

    expect(await titles("")).toEqual(["A", "C"]);
    expect(await titles("?status=done")).toEqual(["B"]);
    expect(await titles("?status=all")).toEqual(["A", "B", "C"]);
    expect(await titles("?status=all&type=ebook")).toEqual(["A", "B"]);
    expect(await titles("?type=audiobook")).toEqual(["C"]);
    expect((await api("/api/requests?status=bogus")).status).toBe(400);
  });

  it("gets, updates and deletes a request by id", async () => {
    const { id } = await create({ type: "ebook", title: "Dune", requestedBy: "Alice" });

    const got = await api(`/api/requests/${id}`);
    expect(got.status).toBe(200);
    expect((await got.json()).data.title).toBe("Dune");

    const updated = await api(`/api/requests/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "rejected", details: "Not available" }),
    });
    expect(updated.status).toBe(200);
    expect((await updated.json()).data).toMatchObject({ status: "rejected", details: "Not available" });

    const deleted = await api(`/api/requests/${id}`, { method: "DELETE" });
    expect(deleted.status).toBe(200);
    expect(await testDb.prisma.mediaRequest.count()).toBe(0);
  });

  it("rejects an empty update", async () => {
    const { id } = await create({ type: "ebook", title: "Dune", requestedBy: "Alice" });
    const res = await api(`/api/requests/${id}`, { method: "PATCH", body: "{}" });
    expect(res.status).toBe(400);
  });

  it("returns 404 for an unknown id", async () => {
    expect((await api("/api/requests/missing")).status).toBe(404);
    expect((await api("/api/requests/missing", { method: "PATCH", body: JSON.stringify({ status: "done" }) })).status).toBe(404);
    expect((await api("/api/requests/missing", { method: "DELETE" })).status).toBe(404);
  });
});
