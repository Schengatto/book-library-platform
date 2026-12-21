import { z } from "zod";

export const logLevels = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;

const DEFAULT_APP_BASE_URL = "http://localhost:8080";

const MIN_PAYMENT_WEBHOOK_SECRET_LENGTH = 16;

const envObject = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z.enum(logLevels).default("info"),
  MONGO_URL: z.string().min(1),
  REDIS_URL: z.string().min(1).optional(),
  SMTP_HOST: z.string().min(1).optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).optional(),
  SMTP_REQUIRE_TLS: z.enum(["true", "false"]).default("true"),
  FEATURE_TIME_TRAVEL: z.enum(["true", "false"]).default("false"),
  FEATURE_API_DOCS: z.enum(["true", "false"]).default("false"),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(1),
  APP_BASE_URL: z.url().optional(),
  PAYMENT_WEBHOOK_SECRET: z.string().min(MIN_PAYMENT_WEBHOOK_SECRET_LENGTH),
});

const PLACEHOLDER_PAYMENT_WEBHOOK_SECRET = "change-me";

const envSchema = envObject.superRefine((values, context) => {
  if (values.NODE_ENV === "production" && values.APP_BASE_URL === undefined) {
    context.addIssue({ code: "custom", path: ["APP_BASE_URL"], message: "Required in production" });
  }
  if (values.NODE_ENV === "production" && values.PAYMENT_WEBHOOK_SECRET === PLACEHOLDER_PAYMENT_WEBHOOK_SECRET) {
    context.addIssue({ code: "custom", path: ["PAYMENT_WEBHOOK_SECRET"], message: "Placeholder refused in production" });
  }
});

export interface AppConfig {
  nodeEnv: "development" | "test" | "production";
  port: number;
  trustProxyHops: number;
  appBaseUrl: string;
  logLevel: string;
  mongoUrl: string;
  redisUrl?: string;
  smtpHost?: string;
  smtpPort?: number;
  smtpRequireTls: boolean;
  featureTimeTravel: boolean;
  featureApiDocs: boolean;
  paymentWebhookSecret: string;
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
    appBaseUrl: values.APP_BASE_URL ?? DEFAULT_APP_BASE_URL,
    logLevel: values.LOG_LEVEL,
    mongoUrl: values.MONGO_URL,
    ...(values.REDIS_URL === undefined ? {} : { redisUrl: values.REDIS_URL }),
    ...(values.SMTP_HOST === undefined ? {} : { smtpHost: values.SMTP_HOST }),
    ...(values.SMTP_PORT === undefined ? {} : { smtpPort: values.SMTP_PORT }),
    smtpRequireTls: values.SMTP_REQUIRE_TLS === "true",
    featureTimeTravel: values.FEATURE_TIME_TRAVEL === "true",
    featureApiDocs: values.FEATURE_API_DOCS === "true",
    paymentWebhookSecret: values.PAYMENT_WEBHOOK_SECRET,
  };
}
