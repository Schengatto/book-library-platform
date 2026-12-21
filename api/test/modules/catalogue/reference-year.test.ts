import { Types } from "mongoose";
import { z, ZodError } from "zod";
import type { NewReference } from "#src/modules/catalogue/import/csv-row";
import type { CatalogueRepository } from "#src/modules/catalogue/repository";
import { createCatalogueService } from "#src/modules/catalogue/service";
import { FakeClock } from "#src/shared/clock/fake-clock";

const LAST_EVENING_OF_2026_IN_BRUSSELS = new Date("2026-12-31T22:30:00Z");
const FIRST_NIGHT_OF_2027_IN_BRUSSELS = new Date("2026-12-31T23:30:00Z");
const REFERENCE_ID = "0123456789abcdef01234567";
const NEW_REFERENCE = { isbn: "0439139600", title: "Harry Potter", author: "J.K. Rowling", retailPriceCents: 2000, copies: 4 };

function previousSchemaIssues(currentYear: number, year: number) {
  const previousYearSchema = z.object({ year: z.number().int().min(1000).max(currentYear).nullable().optional() });
  return previousYearSchema.safeParse({ year }).error?.issues;
}

function catalogueServiceAt(instant: Date) {
  const repository = {
    findById: jest.fn(),
    insert: jest.fn((reference: NewReference) => Promise.resolve({ ...reference, _id: new Types.ObjectId(REFERENCE_ID) })),
    updateById: jest.fn(),
    deleteUnusedById: jest.fn(),
  };
  const service = createCatalogueService({
    repository: repository as unknown as CatalogueRepository,
    catalogueSearch: { search: jest.fn() },
    viewerStatusLookup: { findViewerStatus: jest.fn() },
    referenceWaitlist: { runInTransaction: jest.fn(), serveFreeCopies: jest.fn(), cancelWaitlist: jest.fn() },
    businessClock: new FakeClock(instant),
  });
  return { service, repository };
}

async function zodErrorOf(action: () => Promise<unknown>): Promise<ZodError> {
  const error: unknown = await action().catch((rejection: unknown) => rejection);
  expect(error).toBeInstanceOf(ZodError);
  return error as ZodError;
}

function expectNoRepositoryCall(repository: ReturnType<typeof catalogueServiceAt>["repository"]): void {
  Object.values(repository).forEach((method) => {
    expect(method).not.toHaveBeenCalled();
  });
}

describe.each([
  ["on the 31st December", LAST_EVENING_OF_2026_IN_BRUSSELS, 2026],
  ["on the 1st January", FIRST_NIGHT_OF_2027_IN_BRUSSELS, 2027],
])("year of a reference %s in Brussels", (_label, instant, currentYear) => {
  it("refuses a new reference published after the current year with the previous schema issue", async () => {
    const { service, repository } = catalogueServiceAt(instant);

    const error = await zodErrorOf(() => service.addReference({ ...NEW_REFERENCE, year: currentYear + 1 }));

    expect(error.issues).toEqual(previousSchemaIssues(currentYear, currentYear + 1));
    expect(error.issues[0]).toMatchObject({ code: "too_big", maximum: currentYear, path: ["year"] });
    expectNoRepositoryCall(repository);
  });

  it("refuses an edit to a year after the current one before any repository call", async () => {
    const { service, repository } = catalogueServiceAt(instant);

    const error = await zodErrorOf(() => service.editReference(REFERENCE_ID, { year: currentYear + 1 }));

    expect(error.issues).toEqual(previousSchemaIssues(currentYear, currentYear + 1));
    expectNoRepositoryCall(repository);
  });

  it("accepts a new reference published in the current year", async () => {
    const { service, repository } = catalogueServiceAt(instant);

    const view = await service.addReference({ ...NEW_REFERENCE, year: currentYear });

    expect(view.year).toBe(currentYear);
    expect(repository.insert).toHaveBeenCalledTimes(1);
  });
});
