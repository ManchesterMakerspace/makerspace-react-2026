import * as React from "react";
import Button from "@mui/material/Button";
import FormLabel from "@mui/material/FormLabel";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useQueryContext } from "ui/common/Filters/QueryContext";
import { toDatePicker } from "ui/utils/timeToDate";
import { billingDateBounds, memberHistoryDates } from "./historyDates";

interface Props {
  close(): void;
  onChange(): void;
  subscription?: boolean;
  memberHistory?: boolean;
  invoice?: boolean;
}

export default function BillingDateFilters({ close, onChange, subscription, memberHistory, invoice }: Props) {
  const { params, setParam } = useQueryContext();
  const [start, setStart] = React.useState(toDatePicker(params.startDate) || "");
  const [end, setEnd] = React.useState(toDatePicker(params.endDate) || "");
  const reversed = !!start && !!end && start > end;
  const label = subscription ? "Subscription" : "Transaction";

  const apply = (event: React.FormEvent) => {
    event.preventDefault();
    if (reversed) return;
    const dates = memberHistory && !start && !end ? memberHistoryDates() : billingDateBounds(start, end);
    setParam("startDate", dates.startDate);
    setParam("endDate", dates.endDate);
    onChange();
    close();
  };

  return (
    <Stack component="form" onSubmit={apply} spacing={1} sx={{ mb: 2, maxWidth: 300 }}>
      <FormLabel htmlFor="start-date-filter">Filter by {label} Start</FormLabel>
      <TextField id="start-date-filter" name="start-date-filter" type="date" value={start}
        onChange={event => setStart(event.target.value)} />
      <FormLabel htmlFor="end-date-filter">Filter by {label} End</FormLabel>
      <TextField id="end-date-filter" name="end-date-filter" type="date" value={end}
        onChange={event => setEnd(event.target.value)} error={reversed}
        helperText={reversed ? "End date must be on or after start date." : undefined} />
      <Typography variant="body2" color="text.secondary">
        {invoice ? "Uses the invoice creation date. " : ""}Includes both dates in Eastern time.
        {memberHistory && " Clear both to reset to 181 days ago through today."}
      </Typography>
      <Button type="submit" variant="contained" disabled={reversed}>Apply dates</Button>
    </Stack>
  );
}
