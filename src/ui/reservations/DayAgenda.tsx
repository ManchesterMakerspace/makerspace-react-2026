import * as React from "react";
import { reservationResourceLabel } from './resourceLabel';
import { reservationStatusColor, reservationStatusLabel } from "./ReservationStatusNote";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import { Reservation, ReservationBlackoutOccurrence } from "app/entities/reservation";
import moment from "ui/utils/moment";

const ZONE = "America/New_York";
const ROW_HEIGHT = 38;

interface PositionedReservation<T> {
  reservation: T;
  startRow: number;
  endRow: number;
  lane: number;
}

const dayGrid = (date: string) => {
  const dayStart = moment.tz(date, ZONE).startOf("day");
  const dayEnd = dayStart.clone().add(1, "day");
  const slotCount = dayEnd.diff(dayStart, "minutes") / 30;
  return { dayStart, dayEnd, slotCount };
};

const daySlotCount = (date: string) => dayGrid(date).slotCount;

const gridRows = (startAt: string, endAt: string, date: string) => {
  const { dayStart, dayEnd, slotCount } = dayGrid(date);
  const start = moment.max(moment(startAt).tz(ZONE), dayStart);
  const end = moment.min(moment(endAt).tz(ZONE), dayEnd);
  const startRow = Math.max(0, Math.floor(start.diff(dayStart, "minutes") / 30));
  const endRow = Math.min(slotCount, Math.ceil(end.diff(dayStart, "minutes") / 30));
  return { startRow, endRow: Math.max(startRow + 1, endRow) };
};

const positionReservations = <T extends Pick<Reservation, "startAt" | "endAt">>(
  reservations: T[],
  date: string
): { items: PositionedReservation<T>[]; lanes: number } => {
  const slotCount = daySlotCount(date);
  const laneEnds: number[] = [];
  const items = reservations
    .map(reservation => ({ reservation, ...gridRows(reservation.startAt, reservation.endAt, date) }))
    .filter(item => item.startRow < slotCount && item.endRow > 0)
    .sort((left, right) => left.startRow - right.startRow || left.endRow - right.endRow)
    .map(item => {
      let lane = laneEnds.findIndex(endRow => endRow <= item.startRow);
      if (lane < 0) {
        lane = laneEnds.length;
        laneEnds.push(item.endRow);
      } else {
        laneEnds[lane] = item.endRow;
      }
      return { ...item, lane };
    });

  return { items, lanes: Math.max(1, laneEnds.length) };
};

const DayAgenda: React.FC<{
  date: string;
  reservations: Reservation[];
  blackouts: ReservationBlackoutOccurrence[];
}> = ({ date, reservations, blackouts }) => {
  const positioned = React.useMemo(
    // An approved booking can overlap a blackout. Give both their own
    // lane so the booking never hides the closure or its explanation.
    () => positionReservations([...reservations, ...blackouts], date),
    [reservations, blackouts, date]
  );
  const slotCount = React.useMemo(() => daySlotCount(date), [date]);
  const slots = React.useMemo(
    () => Array.from({ length: slotCount }, (_, index) =>
      moment.tz(date, ZONE).startOf("day").add(index * 30, "minutes")
    ),
    [date, slotCount]
  );

  return (
    <Paper sx={{ p: 2 }}>
      <Typography variant="h6" component="h2">Day Agenda</Typography>
      {/* Times and events share the same grid. A short slot can grow to fit a
          long title or zoomed text without shifting times out of alignment. */}
      <Box role="region" aria-label="Day agenda times and bookings" tabIndex={0} sx={{
        mt: 1, display: "grid", maxHeight: 720, overflow: "auto",
        gridTemplateRows: `repeat(${slotCount}, minmax(${ROW_HEIGHT}px, auto))`,
        gridTemplateColumns: `4rem repeat(${positioned.lanes}, minmax(10rem, 1fr))`,
      }}>
        {slots.map((slot, index) => (
          <Box key={slot.toISOString()} sx={{
            gridRow: index + 1, gridColumn: "1 / -1", borderTop: 1, borderColor: "divider", pt: 0.5,
          }}>
            <Typography variant="caption">{slot.format("HH:mm")}</Typography>
          </Box>
        ))}
        {positioned.items.map(({ reservation, startRow, endRow, lane }) => {
          const placement = {
            gridRow: `${startRow + 1} / ${endRow + 1}`, gridColumn: lane + 2,
            minWidth: 0, overflowWrap: "anywhere", p: 1, m: 0.25, borderLeft: "4px solid",
          };
          const times = `${moment(reservation.startAt).tz(ZONE).format("HH:mm")}–${moment(reservation.endAt).tz(ZONE).format("HH:mm")}`;
          if ("blackoutId" in reservation) {
            return <Box key={`${reservation.blackoutId}-${reservation.startAt}`}
              sx={{ ...placement, bgcolor: "action.hover", borderLeftColor: "text.secondary" }}>
              <Typography variant="body2" sx={{ fontWeight: "bold" }}>No Reservations Available: {reservation.title}</Typography>
              <Typography variant="caption">{times}</Typography>
            </Box>;
          }
          const tone = reservationStatusColor(reservation.status);
          return <Paper key={reservation.id} elevation={2}
            sx={{ ...placement, borderLeftColor: tone === "default" ? "text.secondary" : `${tone}.main` }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
              <strong>
                {reservation.calendarHtmlLink
                  ? <a href={reservation.calendarHtmlLink} target="_blank" rel="noopener noreferrer">
                      {reservation.title}
                    </a>
                  : reservation.title}
              </strong>
              <Chip label={reservationStatusLabel(reservation.status)} color={tone} size="small" />
            </Box>
            <Typography variant="caption" component="div">
              {reservation.memberName} ·{" "}
              {reservation.outOfServiceToolNames?.length ? `Out of service: ${reservation.outOfServiceToolNames.join(", ")}. ` : ""}
              {reservationResourceLabel(reservation)}
            </Typography>
            <Typography variant="caption" component="div">{times}</Typography>
          </Paper>;
        })}
      </Box>
    </Paper>
  );
};

export { daySlotCount, gridRows, positionReservations };
export default DayAgenda;
