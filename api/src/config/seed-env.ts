import { z } from "zod";
import { logLevels, withoutBlankValues } from "./env";

const DEFAULT_SEED_CSV_PATH = "/app/resources/books_sample.csv";

const seedEnvSchema = z.object({
  LOG_LEVEL: z.enum(logLevels).default("info"),
  MONGO_URL: z.string().min(1),
  LIBRARIAN_EMAIL: z.string().min(1),
  LIBRARIAN_PASSWORD: z.string().min(1),
  SEED_CSV_PATH: z.string().min(1).default(DEFAULT_SEED_CSV_PATH),
});

export interface SeedConfig {
  mongoUrl: string;
  logLevel: string;
  librarianEmail: string;
  librarianPassword: string;
  seedCsvPath: string;
}

export function loadSeedConfig(env: NodeJS.ProcessEnv = process.env): SeedConfig {
  const parsed = seedEnvSchema.safeParse(withoutBlankValues(env));
  if (!parsed.success) {
    const invalidVariables = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Invalid configuration: ${invalidVariables}`);
  }
  const values = parsed.data;
  return {
    mongoUrl: values.MONGO_URL,
    logLevel: values.LOG_LEVEL,
    librarianEmail: values.LIBRARIAN_EMAIL,
    librarianPassword: values.LIBRARIAN_PASSWORD,
    seedCsvPath: values.SEED_CSV_PATH,
  };
}
