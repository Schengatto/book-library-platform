import { Schema } from "mongoose";

export const SETTINGS_MODEL = "Setting";
export const CLOCK_SETTINGS_ID = "clock";

export interface SettingRecord {
  _id: string;
  offsetMs: number;
}

const settingsDefinition = {
  _id: { type: String, required: true },
  offsetMs: { type: Number, required: true, default: 0 },
};

export const settingsSchema = new Schema<SettingRecord>(settingsDefinition, {
  autoIndex: false,
  timestamps: false,
  collection: "settings",
});
