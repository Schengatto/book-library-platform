import { loadPrepareDatabaseConfig, loadSeedConfig } from "#src/config/seed-env";

const mongoUrl = "mongodb://localhost/library";
const librarianEnv = { MONGO_URL: mongoUrl, LIBRARIAN_EMAIL: "librarian@library.local", LIBRARIAN_PASSWORD: "change-me" };

describe("loadPrepareDatabaseConfig", () => {
  it("reads the variables and defaults the log level", () => {
    expect(loadPrepareDatabaseConfig(librarianEnv)).toEqual({
      mongoUrl,
      logLevel: "info",
      librarianEmail: "librarian@library.local",
      librarianPassword: "change-me",
    });
  });

  it("names the missing variables", () => {
    expect(() => loadPrepareDatabaseConfig({ MONGO_URL: mongoUrl })).toThrow("Invalid configuration: LIBRARIAN_EMAIL, LIBRARIAN_PASSWORD");
  });

  it("does not need the CSV path", () => {
    expect(() => loadPrepareDatabaseConfig(librarianEnv)).not.toThrow();
  });
});

describe("loadSeedConfig", () => {
  it("reads the variables and defaults the log level and the CSV path", () => {
    expect(loadSeedConfig({ MONGO_URL: mongoUrl })).toEqual({
      mongoUrl,
      logLevel: "info",
      seedCsvPath: "/app/resources/books_sample.csv",
    });
  });

  it("takes the CSV path from SEED_CSV_PATH", () => {
    expect(loadSeedConfig({ MONGO_URL: mongoUrl, SEED_CSV_PATH: "../resources/books_sample.csv" }).seedCsvPath).toBe("../resources/books_sample.csv");
  });

  it("does not need the librarian credentials", () => {
    expect(() => loadSeedConfig({ MONGO_URL: mongoUrl })).not.toThrow();
  });

  it("names the missing variable", () => {
    expect(() => loadSeedConfig({})).toThrow("Invalid configuration: MONGO_URL");
  });
});
