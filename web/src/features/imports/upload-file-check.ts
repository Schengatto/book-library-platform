export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export const FILE_TOO_LARGE_MESSAGE = "The file is too large, the limit is 5 MB";
export const FILE_NOT_CSV_MESSAGE = "The file must be a CSV file";

export const UPLOAD_ERROR_MESSAGES: Record<number, string> = {
  413: FILE_TOO_LARGE_MESSAGE,
  415: FILE_NOT_CSV_MESSAGE,
};

export function uploadFileRefusal(file: Pick<File, "name" | "size">): string | null {
  if (!file.name.toLowerCase().endsWith(".csv")) return FILE_NOT_CSV_MESSAGE;
  if (file.size > MAX_UPLOAD_BYTES) return FILE_TOO_LARGE_MESSAGE;
  return null;
}
