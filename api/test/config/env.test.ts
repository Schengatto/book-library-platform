import { loadConfig } from "#src/config/env";

const mongoUrl = "mongodb://x/db";
const paymentWebhookSecret = "test-webhook-secret";
const baseEnv = { MONGO_URL: mongoUrl, PAYMENT_WEBHOOK_SECRET: paymentWebhookSecret };

describe("loadConfig", () => {
  it("throws when MONGO_URL is missing", () => {
    expect(() => loadConfig({})).toThrow("Invalid configuration: MONGO_URL");
  });

  it("applies the defaults", () => {
    expect(loadConfig({ ...baseEnv })).toEqual({
      nodeEnv: "development",
      port: 3000,
      trustProxyHops: 1,
      appBaseUrl: "http://localhost:8080",
      logLevel: "info",
      mongoUrl,
      smtpRequireTls: true,
      featureTimeTravel: false,
      featureApiDocs: false,
      paymentWebhookSecret,
    });
  });

  it("requires PAYMENT_WEBHOOK_SECRET", () => {
    expect(() => loadConfig({ MONGO_URL: mongoUrl })).toThrow("Invalid configuration: PAYMENT_WEBHOOK_SECRET");
  });

  it("refuses a PAYMENT_WEBHOOK_SECRET shorter than 16 characters", () => {
    expect(() => loadConfig({ ...baseEnv, PAYMENT_WEBHOOK_SECRET: "a".repeat(15) })).toThrow(
      "Invalid configuration: PAYMENT_WEBHOOK_SECRET",
    );
    expect(loadConfig({ ...baseEnv, PAYMENT_WEBHOOK_SECRET: "a".repeat(16) }).paymentWebhookSecret).toBe("a".repeat(16));
  });

  it("refuses the placeholder PAYMENT_WEBHOOK_SECRET in production", () => {
    const productionEnv = { ...baseEnv, PAYMENT_WEBHOOK_SECRET: "change-me", APP_BASE_URL: "https://library.example" };

    expect(() => loadConfig({ ...productionEnv, NODE_ENV: "production" })).toThrow("Invalid configuration: PAYMENT_WEBHOOK_SECRET");
  });

  it("reads port, log level, environment and redis url", () => {
    const config = loadConfig({
      ...baseEnv,
      REDIS_URL: "redis://redis:6379",
      PORT: "8081",
      LOG_LEVEL: "debug",
      NODE_ENV: "production",
      APP_BASE_URL: "https://library.example",
    });

    expect(config).toMatchObject({ port: 8081, logLevel: "debug", nodeEnv: "production", redisUrl: "redis://redis:6379" });
  });

  it("requires APP_BASE_URL in production", () => {
    expect(() => loadConfig({ ...baseEnv, NODE_ENV: "production" })).toThrow("Invalid configuration: APP_BASE_URL");
  });

  it("accepts an http APP_BASE_URL in production", () => {
    const config = loadConfig({ ...baseEnv, NODE_ENV: "production", APP_BASE_URL: "http://localhost:8080" });

    expect(config.appBaseUrl).toBe("http://localhost:8080");
  });

  it("defaults APP_BASE_URL outside production", () => {
    expect(loadConfig({ ...baseEnv, NODE_ENV: "development" }).appBaseUrl).toBe("http://localhost:8080");
    expect(loadConfig({ ...baseEnv, NODE_ENV: "test" }).appBaseUrl).toBe("http://localhost:8080");
  });

  it("rejects an APP_BASE_URL that is not a url", () => {
    expect(() => loadConfig({ ...baseEnv, APP_BASE_URL: "not a url" })).toThrow("Invalid configuration: APP_BASE_URL");
  });

  it("treats a blank variable as missing", () => {
    const config = loadConfig({ ...baseEnv, REDIS_URL: "", PORT: "" });

    expect(config.redisUrl).toBeUndefined();
    expect(config.port).toBe(3000);
  });

  it("reads the SMTP endpoint and leaves it optional", () => {
    expect(loadConfig({ ...baseEnv, SMTP_HOST: "mailpit", SMTP_PORT: "1025" })).toMatchObject({
      smtpHost: "mailpit",
      smtpPort: 1025,
    });
    expect(loadConfig({ ...baseEnv }).smtpHost).toBeUndefined();
    expect(() => loadConfig({ ...baseEnv, SMTP_PORT: "abc" })).toThrow("SMTP_PORT");
  });

  it("requires TLS for SMTP unless SMTP_REQUIRE_TLS is false", () => {
    expect(loadConfig({ ...baseEnv }).smtpRequireTls).toBe(true);
    expect(loadConfig({ ...baseEnv, SMTP_REQUIRE_TLS: "false" }).smtpRequireTls).toBe(false);
    expect(() => loadConfig({ ...baseEnv, SMTP_REQUIRE_TLS: "no" })).toThrow("SMTP_REQUIRE_TLS");
  });

  it("parses FEATURE_TIME_TRAVEL as a strict boolean", () => {
    expect(loadConfig({ ...baseEnv, FEATURE_TIME_TRAVEL: "true" }).featureTimeTravel).toBe(true);
    expect(loadConfig({ ...baseEnv, FEATURE_TIME_TRAVEL: "false" }).featureTimeTravel).toBe(false);
    expect(() => loadConfig({ ...baseEnv, FEATURE_TIME_TRAVEL: "yes" })).toThrow("FEATURE_TIME_TRAVEL");
  });

  it("parses FEATURE_API_DOCS as a strict boolean", () => {
    expect(loadConfig({ ...baseEnv, FEATURE_API_DOCS: "true" }).featureApiDocs).toBe(true);
    expect(loadConfig({ ...baseEnv, FEATURE_API_DOCS: "false" }).featureApiDocs).toBe(false);
    expect(() => loadConfig({ ...baseEnv, FEATURE_API_DOCS: "yes" })).toThrow("FEATURE_API_DOCS");
  });

  it("reads the number of trusted proxy hops", () => {
    expect(loadConfig({ ...baseEnv, TRUST_PROXY_HOPS: "2" }).trustProxyHops).toBe(2);
    expect(() => loadConfig({ ...baseEnv, TRUST_PROXY_HOPS: "-1" })).toThrow("TRUST_PROXY_HOPS");
  });

  it("rejects an out of range port and an unknown log level", () => {
    expect(() => loadConfig({ ...baseEnv, PORT: "70000" })).toThrow("PORT");
    expect(() => loadConfig({ ...baseEnv, LOG_LEVEL: "loud" })).toThrow("LOG_LEVEL");
  });

  it("does not leak values in the error message", () => {
    expect(() => loadConfig({ ...baseEnv, MONGO_URL: "mongodb://user:secret@x/db", PORT: "abc" })).not.toThrow(/secret/);
  });
});
