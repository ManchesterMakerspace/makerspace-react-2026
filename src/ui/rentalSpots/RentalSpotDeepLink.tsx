// @ts-nocheck
import * as React from "react";
import { useParams, useNavigate, Link as RouterLink } from "react-router-dom";
import Paper from "@mui/material/Paper";
import Alert from "@mui/material/Alert";
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Link from "@mui/material/Link";

import { Routing } from "app/constants";
import useReadTransaction from "ui/hooks/useReadTransaction";
import useWriteTransaction from "ui/hooks/useWriteTransaction";
import useRentalEligibility from "ui/rentals/useRentalEligibility";
import ErrorMessage from "ui/common/ErrorMessage";
import { getRentalSpot, createRental } from "api/rentals";
import { useAuthState } from "ui/reducer/hooks";
import { buildProfileRouting } from "ui/member/utils";
import { formatBillingAmount } from "ui/utils/billingInterval";
import { infoBoxSx, warningBoxSx } from "ui/common/statusColors";

// Authenticated landing page for a rental spot deep link / QR code.
// Skips the browse/search step — drops the member straight into the
// confirm/sign-agreement flow for this specific spot.
const RentalSpotDeepLink: React.FC = () => {
  const { spotId } = useParams<{ spotId: string }>();
  const navigate = useNavigate();
  const { currentUser } = useAuthState();

  const [requestNotes, setRequestNotes] = React.useState<string>("");
  const [confirmOpen,  setConfirmOpen]  = React.useState(false);

  const eligibility = useRentalEligibility(currentUser);

  const { data: spot, isRequesting: loading, error: loadError } = useReadTransaction(
    getRentalSpot, { id: spotId }, !spotId, `rental-spot-deep-link-${spotId}`
  );

  const onSuccess = React.useCallback((response: any) => {
    const rentalId = response?.response?.data?.id || response?.data?.id || response?.id;
    setConfirmOpen(false);

    if (rentalId) {
      navigate(
        Routing.Documents
          .replace(Routing.PathPlaceholder.Resource, "rental")
          .replace(Routing.PathPlaceholder.ResourceId, rentalId)
      );
    } else {
      navigate(Routing.Rentals);
    }
  }, [navigate]);

  const { call: requestRental, isRequesting: requesting, error: requestError } = useWriteTransaction(
    createRental, onSuccess
  );

  const handleConfirm = React.useCallback(() => {
    if (!spot?.id) return;
    requestRental({ body: { rentalSpotId: spot.id, notes: requestNotes } });
  }, [spot, requestNotes, requestRental]);

  if (loading) {
    return (
      <Grid container spacing={2} sx={{ py: 3 }}>
        <Grid size={{ xs: 12 }}>
          <CircularProgress size={24} />
          <Typography variant="body2" display="inline" style={{ marginLeft: 8 }}>
            Loading rental spot...
          </Typography>
        </Grid>
      </Grid>
    );
  }

  if (loadError) {
    return (
      <Grid container spacing={2} sx={{ py: 3 }}>
        <Grid size={{ xs: 12 }}>
          <ErrorMessage error={loadError} />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <Link component={RouterLink} to={Routing.Rentals}>Browse all rentals</Link>
        </Grid>
      </Grid>
    );
  }

  if (!spot) {
    return (
      <Grid container spacing={2} sx={{ py: 3 }}>
        <Grid size={{ xs: 12 }}>
          <Typography>This rental spot could not be found.</Typography>
        </Grid>
        <Grid size={{ xs: 12 }}>
          <Link component={RouterLink} to={Routing.Rentals}>Browse all rentals</Link>
        </Grid>
      </Grid>
    );
  }

  return (
    <Grid container spacing={2} sx={{ py: 3, mx: "auto", maxWidth: 600, overflowWrap: "anywhere" }}>
      <Grid size={{ xs: 12 }}>
        <Typography component="h1" variant="h5" gutterBottom>{spot.number}</Typography>
        <Typography variant="body2" color="textSecondary">{spot.location}</Typography>
      </Grid>

      {/* Eligibility warnings */}
      {!eligibility.loading && !eligibility.eligible && (
        <Grid size={{ xs: 12 }}>
          {eligibility.reasons.map((reason, i) => (
            <Alert key={i} severity="warning" sx={{ mb: 1 }}>{reason}</Alert>
          ))}
        </Grid>
      )}

      {!spot.available && (
        <Grid size={{ xs: 12 }}>
          <Typography variant="body2" sx={warningBoxSx}>
            This spot is currently unavailable — it may already be rented.
          </Typography>
          <Button
            id="rental-deep-link-pick-available"
            variant="contained" color="primary"
            onClick={() => navigate(`${buildProfileRouting(currentUser.id)}/rentals`)}
          >
            Click here to pick an available rental
          </Button>
        </Grid>
      )}

      {spot.available && (
        <>
          <Grid size={{ xs: 12 }}>
            <Paper variant="outlined" sx={{ py: 1.5, px: 2 }}>
              <Grid container spacing={1}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography variant="body2"><strong>Type:</strong> {spot.rentalTypeDisplayName}</Typography>
                  {spot.description && (
                    <Typography variant="body2"><strong>Description:</strong> {spot.description}</Typography>
                  )}
                  {spot.invoiceOptionAmount != null && (
                    <Typography variant="body2"><strong>Cost:</strong> {formatBillingAmount(spot.invoiceOptionAmount, spot.invoiceOptionQuantity, !!spot.invoiceOptionPlanId)}</Typography>
                  )}
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  {spot.requiresApproval ? (
                    <Typography variant="body2" sx={infoBoxSx}>
                      This rental requires admin approval. No charge until approved and agreement is signed.
                    </Typography>
                  ) : (
                    <Typography variant="body2" sx={infoBoxSx}>
                      After confirming you will be asked to sign the rental agreement. An invoice will be generated once the agreement is signed.
                    </Typography>
                  )}
                </Grid>
                {spot.requiresApproval && (
                  <Grid size={{ xs: 12 }}>
                    <TextField
                      fullWidth multiline rows={2}
                      label="Notes for admin (optional)"
                      value={requestNotes}
                      onChange={e => setRequestNotes(e.target.value)}
                      variant="outlined" size="small"
                    />
                  </Grid>
                )}
              </Grid>
            </Paper>
          </Grid>

          <Grid size={{ xs: 12 }}>
            <Button
              id="rental-deep-link-continue"
              variant="contained" color="primary"
              disabled={!eligibility.eligible || eligibility.loading}
              onClick={() => setConfirmOpen(true)}
            >
              {spot.requiresApproval ? "Submit Request" : "Confirm Rental"}
            </Button>
          </Grid>
        </>
      )}

      {confirmOpen && (
        <Dialog open={confirmOpen} onClose={() => !requesting && setConfirmOpen(false)}>
          <DialogTitle>
            {spot.requiresApproval ? "Confirm Rental Request" : "Confirm Rental"}
          </DialogTitle>
          <DialogContent>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12 }}>
                <Typography variant="body1" gutterBottom>
                  <strong>{spot.number}</strong> — {spot.location}
                </Typography>
                {spot.invoiceOptionAmount != null && (
                  <Typography variant="body2" gutterBottom>
                    <strong>Cost:</strong> {formatBillingAmount(spot.invoiceOptionAmount, spot.invoiceOptionQuantity, !!spot.invoiceOptionPlanId)}
                  </Typography>
                )}
              </Grid>
              <Grid size={{ xs: 12 }}>
                {spot.requiresApproval ? (
                  <Typography variant="body2" sx={infoBoxSx}>
                    Your request will be sent to an admin for approval. You will be notified by email and Slack once reviewed.
                  </Typography>
                ) : (
                  <Typography variant="body2" sx={infoBoxSx}>
                    You will be directed to review and sign the rental agreement. An invoice will be generated after signing.
                  </Typography>
                )}
              </Grid>
            </Grid>
            <ErrorMessage error={requestError} />
          </DialogContent>
          <DialogActions>
            <Button
              id="rental-deep-link-confirm"
              variant="contained" color="primary"
              disabled={requesting}
              onClick={handleConfirm}
            >
              {requesting ? "Processing..." : (spot.requiresApproval ? "Submit Request" : "Confirm & Sign Agreement")}
            </Button>
            <Button onClick={() => setConfirmOpen(false)} disabled={requesting}>Cancel</Button>
          </DialogActions>
        </Dialog>
      )}
    </Grid>
  );
};

export default RentalSpotDeepLink;
