import { billingDateBounds, memberHistoryDates } from "ui/billing/historyDates";

describe("billing history dates", () => {
  afterEach(() => jest.useRealTimers());

  it("counts 181 full Eastern calendar days back from the day the view opens", () => {
    jest.useFakeTimers().setSystemTime(new Date("2027-01-01T02:00:00Z"));
    expect(memberHistoryDates()).toEqual({
      startDate: "2026-07-03T04:00:00.000Z",
      endDate: "2027-01-01T04:59:59.999Z",
    });
    jest.setSystemTime(new Date("2027-01-01T05:00:00Z"));
    expect(memberHistoryDates().startDate).toBe("2026-07-04T04:00:00.000Z");
  });

  it("includes both ends of a day with a daylight saving change", () => {
    expect(billingDateBounds("2026-03-08", "2026-03-08")).toEqual({
      startDate: "2026-03-08T05:00:00.000Z",
      endDate: "2026-03-09T03:59:59.999Z",
    });
  });

  it("leaves a cleared boundary open for older history", () => {
    expect(billingDateBounds("", "2023-11-05")).toEqual({
      startDate: undefined, endDate: "2023-11-06T04:59:59.999Z",
    });
  });
});
