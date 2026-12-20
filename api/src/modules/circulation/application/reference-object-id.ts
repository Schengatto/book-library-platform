import { Types } from "mongoose";
import { isObjectIdString } from "#src/shared/db/object-id";
import { AppError } from "#src/shared/errors/app-error";

export function toReferenceObjectId(referenceId: string): Types.ObjectId {
  if (!isObjectIdString(referenceId)) {
    throw new AppError("NOT_FOUND", 404, "Reference not found");
  }
  return new Types.ObjectId(referenceId);
}
