import { omitQueryString } from "#src/shared/logging/omit-query-string";

describe("omitQueryString", () => {
  it("keeps the path and drops the query string and the parsed query", () => {
    const serialized = omitQueryString({
      id: "r1",
      method: "GET",
      url: "/api/v1/desk/borrowings?email=reader%40library.test",
      query: { email: "reader@library.test" },
    });

    expect(serialized).toEqual({ id: "r1", method: "GET", url: "/api/v1/desk/borrowings" });
    expect(JSON.stringify(serialized)).not.toContain("reader");
  });

  it("leaves a url without a query string unchanged", () => {
    expect(omitQueryString({ url: "/api/v1/borrowings" })).toEqual({ url: "/api/v1/borrowings" });
  });
});
