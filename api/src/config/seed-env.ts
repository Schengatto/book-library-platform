import { z } from "zod";
import { logLevels, withoutBlankValues } from "./env";

const DEFAULT_SEED_CSV_PATH = "/app/resources/books_sample.csv";

const prepareDatabaseEnvSchema = z.object({
  LOG_LEVEL: z.enum(logLevels).default("info"),
  MONGO_URL: z.string().min(1),
  LIBRARIAN_EMAIL: z.string().min(1),
  LIBRARIAN_PASSWORD: z.string().min(1),
});

const seedEnvSchema = z.object({
  LOG_LEVEL: z.enum(logLevels).default("info"),
  MONGO_URL: z.string().min(1),
  SEED_CSV_PATH: z.string().min(1).default(DEFAULT_SEED_CSV_PATH),
});

export interface PrepareDatabaseConfig {
  mongoUrl: string;
  logLevel: string;
  librarianEmail: string;
  librarianPassword: string;
}

export interface SeedConfig {
  mongoUrl: string;
  logLevel: string;
  seedCsvPath: string;
}

function parseEnv<Schema extends z.ZodType>(schema: Schema, env: NodeJS.ProcessEnv): z.infer<Schema> {
  const parsed = schema.safeParse(withoutBlankValues(env));
  if (!parsed.success) {
    const invalidVariables = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Invalid configuration: ${invalidVariables}`);
  }
  return parsed.data;
}

export function loadPrepareDatabaseConfig(env: NodeJS.ProcessEnv = process.env): PrepareDatabaseConfig {
  const values = parseEnv(prepareDatabaseEnvSchema, env);
  return {
    mongoUrl: values.MONGO_URL,
    logLevel: values.LOG_LEVEL,
    librarianEmail: values.LIBRARIAN_EMAIL,
    librarianPassword: values.LIBRARIAN_PASSWORD,
  };
}

export function loadSeedConfig(env: NodeJS.ProcessEnv = process.env): SeedConfig {
  const values = parseEnv(seedEnvSchema, env);
  return {
    mongoUrl: values.MONGO_URL,
    logLevel: values.LOG_LEVEL,
    seedCsvPath: values.SEED_CSV_PATH,
  };
}
