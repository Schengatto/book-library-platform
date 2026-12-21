import { emptyBodySchema, emptyQuerySchema, objectIdParamsSchema } from "#src/shared/http/route-set/shared-schemas";

describe("shared route schemas", () => {
  it("turns a missing body into an empty object and rejects any key", () => {
    expect(emptyBodySchema.parse(undefined)).toEqual({});
    expect(emptyBodySchema.parse({})).toEqual({});
    expect(emptyBodySchema.safeParse({ note: "x" }).success).toBe(false);
  });

  it("accepts only an empty query", () => {
    expect(emptyQuerySchema.parse({})).toEqual({});
    expect(emptyQuerySchema.safeParse({ page: "1" }).success).toBe(false);
    expect(emptyQuerySchema.safeParse(undefined).success).toBe(false);
  });

  it("accepts a 24 hex id in any case and nothing else", () => {
    expect(objectIdParamsSchema.parse({ id: "0123456789ABCDEF01234567" })).toEqual({ id: "0123456789ABCDEF01234567" });
    expect(objectIdParamsSchema.safeParse({ id: "abc" }).success).toBe(false);
    expect(objectIdParamsSchema.safeParse({ id: "0123456789abcdef0123456g" }).success).toBe(false);
    expect(objectIdParamsSchema.safeParse({ id: "0123456789abcdef01234567", extra: "x" }).success).toBe(false);
  });
});
