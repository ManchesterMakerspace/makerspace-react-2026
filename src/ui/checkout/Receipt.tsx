import * as React from "react";
import { useNavigate, useParams } from 'react-router-dom';

import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

import { buildProfileRouting } from "ui/member/utils";
import { useAuthState } from "../reducer/hooks";
import { ActionButton } from "../common/ButtonRow";
import DocumentFrame from "../documents/Document";

export const buildReceiptUrl = (id: string, admin: boolean) => `${process.env.BASE_URL || ""}/api/${admin ? "admin/" : ""}billing/receipts/${id}`;
const receiptContainerId = "receipt-container";

const Receipt: React.FC = () => {
  const { currentUser: { id: userId } } = useAuthState();
  const { invoiceId } = useParams();
  const navigate = useNavigate();
  const [receiptReady, setReceiptReady] = React.useState(false);
  const goToProfile = React.useCallback(() => navigate(buildProfileRouting(userId)), [history, userId]);
  const printReceipt = React.useCallback(() => {
    window.frames[receiptContainerId].focus();
    window.frames[receiptContainerId].print();
  }, [window.frames]);

  return (
    <>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <Typography variant="h4" component="h1">Thank you for your purchase!</Typography>
          <Typography variant="subtitle1">Details regarding your purchase can be found below.</Typography>
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <Stack direction={{ xs: "column", sm: "row" }} sx={{ gap: 1, justifyContent: "flex-end", flexWrap: "wrap" }}>
            <ActionButton
              label="Print Receipt"
              disabled={!receiptReady}
              color="primary"
              variant="contained"
              onClick={printReceipt}
            />
            <ActionButton
              id="return-to-profile"
              variant="outlined"
              color="primary"
              label="Return to profile"
              onClick={goToProfile}
            />
          </Stack>
        </Grid>
      </Grid>
      <DocumentFrame id={receiptContainerId} src={buildReceiptUrl(invoiceId, false)} fullHeight={true} onReadyChange={setReceiptReady}/>
    </>
  )
}

export default Receipt;
