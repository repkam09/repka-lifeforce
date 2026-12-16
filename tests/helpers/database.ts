import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { TEST_DB_TEMPLATE_ENV } from "../global-setup";

export type TestDatabase = {
  prisma: PrismaClient;
  /** Delete all rows from all tables. Call from beforeEach. */
  reset: () => Promise<void>;
  /** Disconnect and delete the database file. Call from afterAll. */
  cleanup: () => Promise<void>;
};

/**
 * Creates a throwaway SQLite database for the current test file, copied from the migrated template
 * built in tests/global-setup.ts. Tests run real Prisma queries against it; do not mock Prisma.
 */
export async function createTestDatabase(): Promise<TestDatabase> {
  const template = process.env[TEST_DB_TEMPLATE_ENV];
  if (!template) {
    throw new Error(`${TEST_DB_TEMPLATE_ENV} is not set. Is tests/global-setup.ts registered as a vitest globalSetup?`);
  }

  const dir = mkdtempSync(path.join(tmpdir(), "lifeforce-test-db-"));
  const file = path.join(dir, "test.sqlite");
  copyFileSync(template, file);

  const prisma = new PrismaClient({ datasourceUrl: `file:${file}` });
  await prisma.$connect();

  return {
    prisma,
    reset: async () => {
      const tables = await prisma.$queryRaw<{ name: string }[]>`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%'`;
      for (const table of tables) {
        await prisma.$executeRawUnsafe(`DELETE FROM "${table.name}"`);
      }
    },
    cleanup: async () => {
      await prisma.$disconnect();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
