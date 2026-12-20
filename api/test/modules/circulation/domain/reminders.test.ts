import { dueSoonEvent, dueSoonWindow, overdueCutoff, overdueEvent } from "#src/modules/circulation/domain/reminders";

const itWithTemporal = typeof Temporal === "undefined" ? it.skip : it;

const book = { title: "Dune", author: "Frank Herbert", dueDate: "2027-03-27" };

describe("reminders", () => {
  itWithTemporal("opens the due soon window from today to two days ahead", () => {
    expect(dueSoonWindow("2027-03-10")).toEqual({ from: "2027-03-10", to: "2027-03-12" });
  });

  itWithTemporal("puts the overdue cutoff seven days before today", () => {
    expect(overdueCutoff("2027-03-10")).toBe("2027-03-03");
  });

  it("keys the due soon event on the borrowing and keeps only the template data", () => {
    expect(dueSoonEvent("abc", book)).toEqual({
      eventKey: "due-soon:abc",
      event: "DueSoon",
      template: "due-soon",
      data: book,
    });
  });

  it("keys the overdue event on the borrowing with the seven day suffix", () => {
    expect(overdueEvent("abc", book)).toEqual({
      eventKey: "overdue-7d:abc",
      event: "Overdue",
      template: "overdue",
      data: book,
    });
  });
});
