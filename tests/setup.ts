// Vitest setup file. Runs before every test file.
import { beforeEach, vi } from "vitest";

// Config calls dotenv.config() on import. Never let a developer's local .env leak into tests.
vi.mock("dotenv", () => ({
  config: vi.fn(),
  default: { config: vi.fn() },
}));

// The real Logger builds a new pino transport (a worker thread) on every call. Tests use silent mocks
// instead; assert on `Logger.error` etc. when logging behavior matters.
vi.mock("../src/utils/logger", () => ({
  Logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

// Start every test from a clean slate for anything Config reads. Tests opt in to values with vi.stubEnv().
const SCRUBBED_PREFIXES = [
  "LIFEFORCE_",
  "TELEGRAM_",
  "SUPABASE_",
  "TEMPORAL_",
  "OPENAI_",
  "AXIOM_",
  "BRAVE_",
  "WEATHER_",
  "LAST_FM_",
  "TRANSMIS",
  "HOME_ASSISTANT_",
];

beforeEach(() => {
  for (const key of Object.keys(process.env)) {
    if (SCRUBBED_PREFIXES.some((prefix) => key.startsWith(prefix))) {
      delete process.env[key];
    }
  }
});
