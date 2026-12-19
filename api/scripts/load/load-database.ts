export const APPLICATION_DATABASE = "library";
export const DEFAULT_LOAD_DATABASE = "library_load";

const DATABASE_FLAG = "--db";

function readDatabaseFlag(argv: string[]): string | undefined {
  const flagIndex = argv.indexOf(DATABASE_FLAG);
  if (flagIndex >= 0) {
    return argv[flagIndex + 1] ?? "";
  }
  return argv.find((argument) => argument.startsWith(`${DATABASE_FLAG}=`))?.slice(DATABASE_FLAG.length + 1);
}

export function resolveLoadDatabase(argv: string[], appDatabase: string): string {
  const requested = readDatabaseFlag(argv)?.trim() ?? DEFAULT_LOAD_DATABASE;
  if (requested === "") {
    throw new Error("The --db flag needs a database name");
  }
  if (requested === appDatabase) {
    throw new Error(`Refusing to load the application database ${appDatabase}`);
  }
  return requested;
}
