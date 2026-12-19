import { loadSeedConfig } from "#src/config/seed-env";

const validEnv = { MONGO_URL: "mongodb://localhost/library", LIBRARIAN_EMAIL: "librarian@library.local", LIBRARIAN_PASSWORD: "change-me" };

describe("loadSeedConfig", () => {
  it("reads the variables and defaults the log level and the CSV path", () => {
    expect(loadSeedConfig(validEnv)).toEqual({
      mongoUrl: "mongodb://localhost/library",
      logLevel: "info",
      librarianEmail: "librarian@library.local",
      librarianPassword: "change-me",
      seedCsvPath: "/app/resources/books_sample.csv",
    });
  });

  it("takes the CSV path from SEED_CSV_PATH", () => {
    expect(loadSeedConfig({ ...validEnv, SEED_CSV_PATH: "../resources/books_sample.csv" }).seedCsvPath).toBe("../resources/books_sample.csv");
  });

  it("names the missing variables", () => {
    expect(() => loadSeedConfig({ MONGO_URL: "mongodb://localhost/library" })).toThrow("Invalid configuration: LIBRARIAN_EMAIL, LIBRARIAN_PASSWORD");
  });
});
