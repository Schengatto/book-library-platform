import type { ClientSession, Connection, Types } from "mongoose";
import { IMPORT_UPLOAD_MODEL, type ImportUploadRecord } from "./import-upload-model";

export interface ImportUploadRepository {
  insert(runId: Types.ObjectId, csv: Buffer, createdAt: Date, session?: ClientSession): Promise<void>;
  findCsv(runId: Types.ObjectId): Promise<Buffer | null>;
  remove(runId: Types.ObjectId): Promise<void>;
}

export function createImportUploadRepository(connection: Connection): ImportUploadRepository {
  const uploads = () => connection.model<ImportUploadRecord>(IMPORT_UPLOAD_MODEL);
  return {
    async insert(runId, csv, createdAt, session) {
      const upload: ImportUploadRecord = { _id: runId, csv, createdAt };
      await uploads().create([upload], session ? { session } : {});
    },
    async findCsv(runId) {
      const upload = await uploads().findById(runId).exec();
      return upload?.csv ?? null;
    },
    async remove(runId) {
      await uploads().deleteOne({ _id: runId });
    },
  };
}
