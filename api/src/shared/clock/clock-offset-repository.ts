import type { Connection } from "mongoose";
import { CLOCK_SETTINGS_ID, SETTINGS_MODEL, type SettingRecord } from "./settings-model";

export interface ClockOffsetRepository {
  readOffsetMs(): Promise<number>;
  advanceOffsetMs(deltaMs: number): Promise<number>;
}

export function createClockOffsetRepository(connection: Connection): ClockOffsetRepository {
  const settings = () => connection.model<SettingRecord>(SETTINGS_MODEL);
  return {
    readOffsetMs: async () => {
      const stored = await settings().findById(CLOCK_SETTINGS_ID).lean<SettingRecord>().exec();
      return stored?.offsetMs ?? 0;
    },
    advanceOffsetMs: async (deltaMs) => {
      const updated = await settings()
        .findOneAndUpdate(
          { _id: CLOCK_SETTINGS_ID },
          { $inc: { offsetMs: deltaMs } },
          { upsert: true, returnDocument: "after" },
        )
        .lean<SettingRecord>()
        .exec();
      return updated.offsetMs;
    },
  };
}
