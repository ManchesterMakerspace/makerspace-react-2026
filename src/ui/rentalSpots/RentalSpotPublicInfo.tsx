// @ts-nocheck
import * as React from "react";
import { useParams, useNavigate, Link as RouterLink } from "react-router-dom";
import Paper from "@mui/material/Paper";
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Link from "@mui/material/Link";

import { Routing } from "app/constants";
import useReadTransaction from "ui/hooks/useReadTransaction";
import ErrorMessage from "ui/common/ErrorMessage";
import { getRentalSpotPublic } from "api/rentals";
import { formatBillingAmount } from "ui/utils/billingInterval";
import { infoBoxSx, warningBoxSx } from "ui/common/statusColors";

// Unauthenticated deep-link / QR landing page for a rental spot.
// Shown to anyone who scans a spot's link without being signed in.
// After signing in, the app redirects back to this same URL — which then
// renders RentalSpotDeepLink (the authenticated request/confirm flow).
const RentalSpotPublicInfo: React.FC = () => {
  const { spotId } = useParams<{ spotId: string }>();
  const navigate = useNavigate();

  const { data: spot, isRequesting: loading, error } = useReadTransaction(
    getRentalSpotPublic, { id: spotId }, !spotId, `rental-spot-public-${spotId}`
  );

  // After login, return here so RentalSpotDeepLink (authenticated) renders —
  // it has the correct rent/pick-an-available-rental actions for this spot.
  const goToLogin = React.useCallback(() => {
    const deepLinkPath = Routing.RentalSpotDeepLink.replace(Routing.PathPlaceholder.SpotId, spotId);
    navigate(`${Routing.Login}?redirect=${encodeURIComponent(deepLinkPath)}`);
  }, [navigate, spotId]);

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

  if (error) {
    return (
      <Grid container spacing={2} sx={{ py: 3 }}>
        <Grid size={{ xs: 12 }}>
          <ErrorMessage error={error} />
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
      </Grid>
    );
  }

  return (
    <Grid container spacing={2} sx={{ py: 3, mx: "auto", maxWidth: 600, overflowWrap: "anywhere" }}>
      <Grid size={{ xs: 12 }}>
        <Typography component="h1" variant="h5" gutterBottom>{spot.number}</Typography>
        <Typography variant="body2" color="textSecondary">{spot.location}</Typography>
      </Grid>

      <Grid size={{ xs: 12 }}>
        <Paper variant="outlined" sx={{ py: 1.5, px: 2 }}>
          <Typography variant="body2"><strong>Type:</strong> {spot.rentalTypeDisplayName}</Typography>
          {spot.description && (
            <Typography variant="body2"><strong>Description:</strong> {spot.description}</Typography>
          )}
          {spot.invoiceOptionAmount != null && (
            <Typography variant="body2"><strong>Cost:</strong> {formatBillingAmount(spot.invoiceOptionAmount, spot.invoiceOptionQuantity, !!spot.invoiceOptionPlanId)}</Typography>
          )}
          {spot.requiresApproval && (
            <Typography variant="body2"><strong>Note:</strong> This rental requires admin approval before it becomes active.</Typography>
          )}
        </Paper>
      </Grid>

      <Grid size={{ xs: 12 }}>
        {spot.available ? (
          <Typography variant="body2" sx={infoBoxSx}>
            This spot is currently available.
          </Typography>
        ) : (
          <Typography variant="body2" sx={warningBoxSx}>
            This spot is currently unavailable — it may already be rented.
          </Typography>
        )}
      </Grid>

      <Grid size={{ xs: 12 }}>
        <Button
          id="rental-public-signin"
          variant="contained" color="primary"
          onClick={goToLogin}
        >
          {spot.available
            ? `Click here to rent this ${spot.number}`
            : "Click here to pick an available rental"}
        </Button>
      </Grid>

      <Grid size={{ xs: 12 }}>
        <Typography variant="body2" color="textSecondary">
          Not a member yet? <Link component={RouterLink} to={Routing.SignUp}>Sign up</Link>
        </Typography>
      </Grid>
    </Grid>
  );
};

export default RentalSpotPublicInfo;
