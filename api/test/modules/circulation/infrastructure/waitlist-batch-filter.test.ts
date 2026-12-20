import { Types } from "mongoose";
import { nextBatchFilter } from "#src/modules/circulation/infrastructure/waitlist-batch-filter";

describe("nextBatchFilter", () => {
  const referenceId = new Types.ObjectId();

  it("starts from the head of the waiting list", () => {
    expect(nextBatchFilter(referenceId, null)).toEqual({ referenceId, status: "WAITING" });
  });

  it("continues strictly after the last entry read, breaking ties on the id", () => {
    const joinedAt = new Date("2027-03-01T10:00:00Z");
    const id = new Types.ObjectId();

    expect(nextBatchFilter(referenceId, { joinedAt, id })).toEqual({
      referenceId,
      status: "WAITING",
      $or: [{ joinedAt: { $gt: joinedAt } }, { joinedAt, _id: { $gt: id } }],
    });
  });
});
