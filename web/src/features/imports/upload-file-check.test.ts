import { describe, expect, it } from "vitest";
import {
  FILE_NOT_CSV_MESSAGE,
  FILE_TOO_LARGE_MESSAGE,
  MAX_UPLOAD_BYTES,
  UPLOAD_ERROR_MESSAGES,
  uploadFileRefusal,
} from "./upload-file-check";

const API_LIMIT_5MB_IN_BYTES = 5 * 1024 * 1024;

describe("upload file check", () => {
  it("mirrors the api body limit", () => {
    expect(MAX_UPLOAD_BYTES).toBe(API_LIMIT_5MB_IN_BYTES);
  });

  it("accepts a csv file of exactly the limit, whatever the extension case", () => {
    expect(uploadFileRefusal({ name: "books.csv", size: API_LIMIT_5MB_IN_BYTES })).toBeNull();
    expect(uploadFileRefusal({ name: "BOOKS.CSV", size: 10 })).toBeNull();
  });

  it("refuses a file one byte over the limit", () => {
    expect(uploadFileRefusal({ name: "books.csv", size: API_LIMIT_5MB_IN_BYTES + 1 })).toBe(FILE_TOO_LARGE_MESSAGE);
  });

  it("refuses a file that does not end in .csv", () => {
    expect(uploadFileRefusal({ name: "books.txt", size: 10 })).toBe(FILE_NOT_CSV_MESSAGE);
    expect(uploadFileRefusal({ name: "books.csv.txt", size: 10 })).toBe(FILE_NOT_CSV_MESSAGE);
  });

  it("uses the same wording as the server refusals", () => {
    expect(UPLOAD_ERROR_MESSAGES[413]).toBe(FILE_TOO_LARGE_MESSAGE);
    expect(UPLOAD_ERROR_MESSAGES[415]).toBe(FILE_NOT_CSV_MESSAGE);
  });
});
