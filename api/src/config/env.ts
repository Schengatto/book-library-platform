import { z } from "zod";

export const logLevels = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z.enum(logLevels).default("info"),
  MONGO_URL: z.string().min(1),
  REDIS_URL: z.string().min(1).optional(),
  FEATURE_TIME_TRAVEL: z.enum(["true", "false"]).default("false"),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(1),
  APP_BASE_URL: z.url().default("http://localhost:8080"),
});

export interface AppConfig {
  nodeEnv: "development" | "test" | "production";
  port: number;
  trustProxyHops: number;
  appBaseUrl: string;
  logLevel: string;
  mongoUrl: string;
  redisUrl?: string;
  featureTimeTravel: boolean;
}

export function withoutBlankValues(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ""));
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(withoutBlankValues(env));
  if (!parsed.success) {
    const invalidVariables = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Invalid configuration: ${invalidVariables}`);
  }
  const values = parsed.data;
  return {
    nodeEnv: values.NODE_ENV,
    port: values.PORT,
    trustProxyHops: values.TRUST_PROXY_HOPS,
    appBaseUrl: values.APP_BASE_URL,
    logLevel: values.LOG_LEVEL,
    mongoUrl: values.MONGO_URL,
    ...(values.REDIS_URL === undefined ? {} : { redisUrl: values.REDIS_URL }),
    featureTimeTravel: values.FEATURE_TIME_TRAVEL === "true",
  };
}
