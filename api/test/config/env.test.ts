import { loadConfig } from "#src/config/env";

const mongoUrl = "mongodb://x/db";

describe("loadConfig", () => {
  it("throws when MONGO_URL is missing", () => {
    expect(() => loadConfig({})).toThrow("Invalid configuration: MONGO_URL");
  });

  it("applies the defaults", () => {
    expect(loadConfig({ MONGO_URL: mongoUrl })).toEqual({
      nodeEnv: "development",
      port: 3000,
      trustProxyHops: 1,
      appBaseUrl: "http://localhost:8080",
      logLevel: "info",
      mongoUrl,
      featureTimeTravel: false,
    });
  });

  it("reads port, log level, environment and redis url", () => {
    const config = loadConfig({
      MONGO_URL: mongoUrl,
      REDIS_URL: "redis://redis:6379",
      PORT: "8081",
      LOG_LEVEL: "debug",
      NODE_ENV: "production",
      APP_BASE_URL: "https://library.example",
    });

    expect(config).toMatchObject({ port: 8081, logLevel: "debug", nodeEnv: "production", redisUrl: "redis://redis:6379" });
  });

  it("requires APP_BASE_URL in production", () => {
    expect(() => loadConfig({ MONGO_URL: mongoUrl, NODE_ENV: "production" })).toThrow("Invalid configuration: APP_BASE_URL");
  });

  it("accepts an http APP_BASE_URL in production", () => {
    const config = loadConfig({ MONGO_URL: mongoUrl, NODE_ENV: "production", APP_BASE_URL: "http://localhost:8080" });

    expect(config.appBaseUrl).toBe("http://localhost:8080");
  });

  it("defaults APP_BASE_URL outside production", () => {
    expect(loadConfig({ MONGO_URL: mongoUrl, NODE_ENV: "development" }).appBaseUrl).toBe("http://localhost:8080");
    expect(loadConfig({ MONGO_URL: mongoUrl, NODE_ENV: "test" }).appBaseUrl).toBe("http://localhost:8080");
  });

  it("rejects an APP_BASE_URL that is not a url", () => {
    expect(() => loadConfig({ MONGO_URL: mongoUrl, APP_BASE_URL: "not a url" })).toThrow("Invalid configuration: APP_BASE_URL");
  });

  it("treats a blank variable as missing", () => {
    const config = loadConfig({ MONGO_URL: mongoUrl, REDIS_URL: "", PORT: "" });

    expect(config.redisUrl).toBeUndefined();
    expect(config.port).toBe(3000);
  });

  it("parses FEATURE_TIME_TRAVEL as a strict boolean", () => {
    expect(loadConfig({ MONGO_URL: mongoUrl, FEATURE_TIME_TRAVEL: "true" }).featureTimeTravel).toBe(true);
    expect(loadConfig({ MONGO_URL: mongoUrl, FEATURE_TIME_TRAVEL: "false" }).featureTimeTravel).toBe(false);
    expect(() => loadConfig({ MONGO_URL: mongoUrl, FEATURE_TIME_TRAVEL: "yes" })).toThrow("FEATURE_TIME_TRAVEL");
  });

  it("reads the number of trusted proxy hops", () => {
    expect(loadConfig({ MONGO_URL: mongoUrl, TRUST_PROXY_HOPS: "2" }).trustProxyHops).toBe(2);
    expect(() => loadConfig({ MONGO_URL: mongoUrl, TRUST_PROXY_HOPS: "-1" })).toThrow("TRUST_PROXY_HOPS");
  });

  it("rejects an out of range port and an unknown log level", () => {
    expect(() => loadConfig({ MONGO_URL: mongoUrl, PORT: "70000" })).toThrow("PORT");
    expect(() => loadConfig({ MONGO_URL: mongoUrl, LOG_LEVEL: "loud" })).toThrow("LOG_LEVEL");
  });

  it("does not leak values in the error message", () => {
    expect(() => loadConfig({ MONGO_URL: "mongodb://user:secret@x/db", PORT: "abc" })).not.toThrow(/secret/);
  });
});
