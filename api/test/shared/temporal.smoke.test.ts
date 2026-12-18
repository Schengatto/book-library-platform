const itWithTemporal = typeof Temporal === "undefined" ? it.skip : it;

describe("Temporal runtime", () => {
  itWithTemporal("adds days to a plain date", () => {
    const dueDate = Temporal.PlainDate.from("2026-03-10").add({ days: 21 });

    expect(dueDate.toString()).toBe("2026-03-31");
  });
});
