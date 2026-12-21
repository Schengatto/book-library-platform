import { createReadStream } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { MAX_RECORD_SIZE_BYTES, readCsvEntries, type CsvEntry } from "#src/modules/catalogue/import/read-csv";

async function readAll(path: string): Promise<CsvEntry[]> {
  return readAllFrom(createReadStream(path));
}

async function readAllFrom(source: Readable): Promise<CsvEntry[]> {
  const entries: CsvEntry[] = [];
  for await (const entry of readCsvEntries(source)) {
    entries.push(entry);
  }
  return entries;
}

describe("readCsvEntries", () => {
  let directory: string;

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), "read-csv-"));
  });

  afterAll(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  const writeCsv = async (name: string, content: string): Promise<string> => {
    const path = join(directory, name);
    await writeFile(path, content);
    return path;
  };

  it("keeps the unnamed first column as row_id and reports the line where each record starts", async () => {
    const path = await writeCsv(
      "multiline.csv",
      ',id,title,author,publication_year,publisher\n0,A1,"Two\nlines",Au,2000,P\n\n1,B1,Plain,Au,2001,P\n',
    );

    const entries = await readAll(path);

    expect(entries.map((entry) => entry.kind === "row" && [entry.row.row_id, entry.row.id, entry.line])).toEqual([
      ["0", "A1", 2],
      ["1", "B1", 5],
    ]);
  });

  it("fails the read on a record over the maximum size, because the parser drops the rest of the chunk", async () => {
    const oversized = "x".repeat(MAX_RECORD_SIZE_BYTES + 1);
    const content = `,id,title,author,publication_year,publisher\n0,A1,${oversized},Au,2000,P\n1,B1,T,Au,2001,P\n`;

    await expect(readAllFrom(Readable.from(Buffer.from(content)))).rejects.toThrow(/Max Record Size/);
  });

  it("reads the same entries from an in-memory buffer as from a file", async () => {
    const content = ',id,title,author,publication_year,publisher\n0,A1,T,Au,2000,P\n1,B1,T\n';
    const path = await writeCsv("buffer.csv", content);

    const fromBuffer = await readAllFrom(Readable.from(Buffer.from(content)));

    expect(fromBuffer).toEqual(await readAll(path));
    expect(fromBuffer.map((entry) => entry.kind)).toEqual(["row", "malformed"]);
  });

  it("skips blank lines and keeps the real line of the next invalid record", async () => {
    const path = await writeCsv(
      "blank.csv",
      ",id,title,author,publication_year,publisher\n0,A1,T,Au,2000,P\n\n\n1,B1,T\n\n",
    );

    const entries = await readAll(path);

    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ kind: "row", line: 2 });
    expect(entries[1]).toMatchObject({ kind: "malformed", line: 5 });
  });

  it("reports a record with the wrong column count as malformed with its line and goes on", async () => {
    const path = await writeCsv(
      "short.csv",
      ",id,title,author,publication_year,publisher\n0,A1,T,Au,2000,P\n1,B1,T\n2,C1,T,Au,2002,P\n",
    );

    const entries = await readAll(path);

    expect(entries).toHaveLength(3);
    expect(entries[1]).toMatchObject({ kind: "malformed", line: 3 });
    expect(entries[2]).toMatchObject({ kind: "row", line: 4, row: { id: "C1" } });
  });

  it("reports an unclosed quote with the span of the swallowed records", async () => {
    const path = await writeCsv(
      "quote.csv",
      ',id,title,author,publication_year,publisher\n0,A1,"Open,Au,2000,P\n1,B1,T,Au,2001,P\n',
    );

    const entries = await readAll(path);

    expect(entries).toEqual([{ kind: "malformed", line: 2, detail: expect.stringContaining("lines 2-3") as string }]);
  });

  it("rejects when the file does not exist", async () => {
    await expect(readAll(join(directory, "missing.csv"))).rejects.toThrow();
  });
});
