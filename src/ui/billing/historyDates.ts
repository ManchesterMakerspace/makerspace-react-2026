import moment from "ui/utils/moment";

const zone = "America/New_York";
const lookbackDays = 181;

export function memberHistoryDates() {
  const today = moment.tz(zone);
  return {
    startDate: today.clone().subtract(lookbackDays, "days").startOf("day").toISOString(),
    endDate: today.endOf("day").toISOString(),
  };
}

export function billingDateBounds(start: string, end: string) {
  return {
    startDate: start ? moment.tz(start, "YYYY-MM-DD", zone).startOf("day").toISOString() : undefined,
    endDate: end ? moment.tz(end, "YYYY-MM-DD", zone).endOf("day").toISOString() : undefined,
  };
}
