import * as React from "react";
import moment from "ui/utils/moment";
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Tooltip from "@mui/material/Tooltip";
import { Rental, listRentals, adminListRentals, Member } from "makerspace-ts-api-client";

import StatefulTable from "ui/common/table/StatefulTable";
import { SortDirection } from "ui/common/table/constants";
import { Column } from "ui/common/table/Table";
import { Status } from "ui/constants";
import StatusLabel from "ui/common/StatusLabel";
import ErrorMessage from "ui/common/ErrorMessage";
import { timeToDate } from "ui/utils/timeToDate";
import useReadTransaction from "ui/hooks/useReadTransaction";
import useWriteTransaction from "ui/hooks/useWriteTransaction";
import { cancelRental, markRentalVacated, verifyRentalVacated } from "api/rentals";
import { RentalStatus, RentalStatusDisplay } from "app/entities/rentalSpot";
import { withQueryContext, useQueryContext } from "ui/common/Filters/QueryContext";
import extractTotalItems from "ui/utils/extractTotalItems";
import { useAuthState } from "ui/reducer/hooks";
import { useCapabilities } from "app/permissions";

const rowId = (rental: Rental) => rental.id;

const statusColor = (status: string): Status => {
  switch (status) {
    case RentalStatus.Active:           return Status.Success;
    case RentalStatus.Pending:          return Status.Warn;
    case RentalStatus.PendingAgreement: return Status.Warn;
    case RentalStatus.Vacating:         return Status.Warn;
    case RentalStatus.AwaitingVerification: return Status.Warn;
    case RentalStatus.Cancelled:        return Status.Default;
    case RentalStatus.AgreementDenied:  return Status.Danger;
    case RentalStatus.Denied:           return Status.Danger;
    default:                            return Status.Default;
  }
};

const getDenialReason = (rental: Rental): string => {
  const notes = (rental as any).notes || "";
  const match = notes.match(/Denied: (.+?)(\s*\|.*)?$/);
  return match ? match[1].trim() : "Contact us for details.";
};

type CancelStep = "confirm" | "vacated";
type ModalMode  = "cancel" | "mark_vacated" | "verify_vacated";

const MemberRentalsList: React.FC<{ member: Member; onUpdate?: () => void }> = ({ member, onUpdate }) => {
  const [cancelTarget, setCancelTarget] = React.useState<Rental | null>(null);
  const [cancelStep,   setCancelStep]   = React.useState<CancelStep>("confirm");
  const [modalMode,    setModalMode]    = React.useState<ModalMode>("cancel");
  const [selectedId,   setSelectedId]   = React.useState<string>(undefined);
  const { params, changePage } = useQueryContext();
  const { currentUser: { id: currentUserId } } = useAuthState();
  const { canManageRentals } = useCapabilities();
  const memberLoaded = !!member.id;
  const asAdmin = memberLoaded && canManageRentals && currentUserId !== member.id;
  const memberName = [member.firstname, member.lastname].filter(Boolean).join(" ") || "this member";

  const adminRentalsResponse = useReadTransaction(
    adminListRentals,
    { ...params, memberId: member.id },
    !asAdmin || !memberLoaded,
    "member-rentals-list-admin",
  );
  const memberRentalsResponse = useReadTransaction(
    listRentals,
    { ...params },
    asAdmin || !memberLoaded,
    "member-rentals-list",
  );
  const { isRequesting, data: rentals = [], response, refresh, error } = asAdmin
    ? adminRentalsResponse
    : memberRentalsResponse;

  const selectedRental = (rentals as Rental[]).find(r => r.id === selectedId);
  const selectedStatus = selectedRental ? (selectedRental as any).status as RentalStatus : null;
  const isCancellable  = selectedStatus == null || [RentalStatus.Active, RentalStatus.Pending, RentalStatus.PendingAgreement].includes(selectedStatus);
  const isVacating     = selectedStatus === RentalStatus.Vacating;
  const isAwaitingVerification = selectedStatus === RentalStatus.AwaitingVerification;

  const openCancel = (rental: Rental) => {
    setCancelTarget(rental); setCancelStep("confirm"); setModalMode("cancel");
  };

  const openMarkVacated = (rental: Rental) => {
    setCancelTarget(rental); setModalMode("mark_vacated");
  };

  const openVerifyVacated = (rental: Rental) => {
    setCancelTarget(rental); setModalMode("verify_vacated");
  };

  const closeModal = () => {
    setCancelTarget(null); setCancelStep("confirm"); setModalMode("cancel");
  };

  const onSuccess = React.useCallback(() => {
    closeModal(); refresh(); changePage(0); onUpdate && onUpdate();
  }, [refresh, changePage, onUpdate]);

  const { call: doCancel,      isRequesting: cancelling,     error: cancelError }      = useWriteTransaction(cancelRental,      onSuccess);
  const { call: doMarkVacated, isRequesting: markingVacated, error: markVacatedError } = useWriteTransaction(markRentalVacated, onSuccess);

  const { call: doVerifyVacated, isRequesting: verifying, error: verifyError } = useWriteTransaction(verifyRentalVacated, onSuccess);

  const handleVacated    = (vacated: boolean) => { if (cancelTarget) doCancel({ id: cancelTarget.id, body: { vacated } }); };
  const handleMarkVacated = () => { if (cancelTarget) doMarkVacated({ id: cancelTarget.id }); };
  const handleVerifyVacated = () => { if (cancelTarget) doVerifyVacated({ id: cancelTarget.id }); };

  const isRequesting2 = cancelling || markingVacated || verifying;
  const activeError   = cancelError || markVacatedError || verifyError;

  const columns: Column<Rental>[] = [
    {
      id: "number", label: "Rental",
      cell: (row: Rental) => row.number,
      defaultSortDirection: SortDirection.Asc,
    },
    {
      id: "description", label: "Description",
      cell: (row: Rental) => row.description || "—",
    },
    {
      id: "expiration", label: "Expiration",
      cell: (row: Rental) => row.expiration ? timeToDate(row.expiration) : "—",
      defaultSortDirection: SortDirection.Desc,
    },
    {
      id: "status", label: "Status",
      cell: (row: Rental) => {
        const status = (row as any).status as RentalStatus;

        if (!status || status === RentalStatus.Active) {
          const expired = row.expiration && moment(row.expiration).valueOf() < Date.now();
          return <StatusLabel label={expired ? "Expired" : "Active"} color={expired ? Status.Danger : Status.Success} />;
        }

        if (status === RentalStatus.Denied) {
          const reason = getDenialReason(row);
          return (
            <Tooltip describeChild title={`Reason: ${reason}`} placement="top">
              <span tabIndex={0}><StatusLabel label="Denied" color={Status.Danger} /></span>
            </Tooltip>
          );
        }

        if (status === RentalStatus.AwaitingVerification) {
          return (
            <Tooltip describeChild title="Waiting for staff to check that the space is empty before it is released" placement="top">
              <span tabIndex={0}><StatusLabel label={RentalStatusDisplay[status]} color={statusColor(status)} /></span>
            </Tooltip>
          );
        }

        return (
          <StatusLabel
            label={RentalStatusDisplay[status] || status}
            color={statusColor(status)}
          />
        );
      },
    },
  ];

  const expiryDisplay = cancelTarget?.expiration
    ? timeToDate(cancelTarget.expiration)
    : asAdmin ? "the end of the current rental period" : "the end of your current rental period";

  return (
    <Grid container spacing={3}>
      <Grid size={{ xs: 12 }}>
        <Grid container justifyContent="flex-end" alignItems="center" style={{ marginBottom: 8 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {selectedRental && isCancellable && (
              <Button variant="outlined" color="secondary"
                onClick={() => openCancel(selectedRental)}>
                {asAdmin ? `Cancel Rental for ${memberName}` : "Cancel Rental"}
              </Button>
            )}
            {selectedRental && isVacating && (
              <Button variant="outlined" color="secondary"
                onClick={() => openMarkVacated(selectedRental)}>
                {asAdmin ? `Mark Vacated for ${memberName}` : "Mark Vacated"}
              </Button>
            )}
            {selectedRental && isAwaitingVerification && asAdmin && (
              <Button variant="contained" color="secondary"
                onClick={() => openVerifyVacated(selectedRental)}>
                {`Verify Vacated for ${memberName}`}
              </Button>
            )}
          </div>
        </Grid>

        <StatefulTable
          id="member-rentals-table" title={asAdmin ? `Rentals for ${memberName}` : "My Rentals"}
          loading={isRequesting} data={Object.values(rentals)} error={error}
          totalItems={extractTotalItems(response)}
          selectedIds={selectedId} setSelectedIds={setSelectedId}
          columns={columns} rowId={rowId} renderSearch={false}
        />
      </Grid>

      {/* Cancel — Step 1 */}
      <Dialog open={!!cancelTarget && modalMode === "cancel" && cancelStep === "confirm"} onClose={closeModal}>
        <DialogTitle>{asAdmin ? `Cancel Rental for ${memberName}` : "Cancel Rental"}</DialogTitle>
        <DialogContent>
          <Typography gutterBottom>
            {asAdmin ? (
              <>Are you sure you want to cancel rental <strong>{cancelTarget?.number}</strong> for <strong>{memberName}</strong>?</>
            ) : (
              <>Are you sure you want to cancel your rental of <strong>{cancelTarget?.number}</strong>?</>
            )}
          </Typography>
          <Typography variant="body2" color="textSecondary">
            {asAdmin
              ? `No further charges will be made to ${memberName} after the current rental period ends.`
              : "No further charges will be made after your current rental period ends."}
          </Typography>
          <ErrorMessage error={activeError} />
        </DialogContent>
        <DialogActions>
          <Button color="error" variant="contained" onClick={() => setCancelStep("vacated")}>
            Yes, Cancel
          </Button>
          <Button onClick={closeModal}>Keep Rental</Button>
        </DialogActions>
      </Dialog>

      {/* Cancel — Step 2 */}
      <Dialog open={!!cancelTarget && modalMode === "cancel" && cancelStep === "vacated"} onClose={closeModal}>
        <DialogTitle>{asAdmin ? `Has ${memberName} Vacated This Rental?` : "Have You Vacated Your Rental?"}</DialogTitle>
        <DialogContent>
          <Typography gutterBottom>
            {asAdmin ? (
              <>Has <strong>{memberName}</strong> already removed their belongings from rental <strong>{cancelTarget?.number}</strong>?</>
            ) : (
              <>Have you already removed your belongings from rental <strong>{cancelTarget?.number}</strong>?</>
            )}
          </Typography>
          <Typography variant="body2" sx={{ mt: 1, p: 1.5, bgcolor: "action.hover", borderRadius: 1 }}>
            <strong>Yes</strong> — {asAdmin
              ? "The rental will end immediately and the space will be available for other members."
              : "Staff will check that the space is empty, then your rental ends and the space is available for other members."}
          </Typography>
          <Typography variant="body2" sx={{ mt: 1, p: 1.5, bgcolor: "action.hover", borderRadius: 1 }}>
            <strong>No</strong> — {asAdmin ? "The rental" : "Your rental"} will remain active until <strong>{expiryDisplay}</strong>. Please ensure {asAdmin ? `${memberName} has` : "you have"} vacated by then.
          </Typography>
          <ErrorMessage error={activeError} />
        </DialogContent>
        <DialogActions>
          <Button variant="contained" color="secondary" disabled={isRequesting2}
            onClick={() => handleVacated(true)}>
            {isRequesting2 ? "Processing..." : asAdmin ? "Yes, They Have Vacated" : "Yes, I Have Vacated"}
          </Button>
          <Button variant="outlined" color="secondary" disabled={isRequesting2}
            onClick={() => handleVacated(false)}>
            {isRequesting2 ? "Processing..." : "No, Not Yet"}
          </Button>
          <Button onClick={closeModal} disabled={isRequesting2}>Back</Button>
        </DialogActions>
      </Dialog>

      {/* Mark Vacated */}
      <Dialog open={!!cancelTarget && modalMode === "mark_vacated"} onClose={closeModal}>
        <DialogTitle>{asAdmin ? `Mark Rental as Vacated for ${memberName}` : "Mark Rental as Vacated"}</DialogTitle>
        <DialogContent>
          <Typography gutterBottom>
            {asAdmin ? (
              <>Are you sure <strong>{memberName}</strong> has removed all belongings from rental <strong>{cancelTarget?.number}</strong>?</>
            ) : (
              <>Have you removed all your belongings from rental <strong>{cancelTarget?.number}</strong>?</>
            )}
          </Typography>
          <Typography variant="body2" color="textSecondary">
            {asAdmin
              ? `Confirming will immediately end ${memberName}'s rental and return the space to the available pool.`
              : "Confirming tells staff you have removed your belongings. Your rental ends and the space is released once staff have checked that it is empty."}
          </Typography>
          <ErrorMessage error={activeError} />
        </DialogContent>
        <DialogActions>
          <Button variant="contained" color="secondary" disabled={isRequesting2}
            onClick={handleMarkVacated}>
            {isRequesting2 ? "Processing..." : asAdmin ? "Confirm Member Has Vacated" : "Yes, I Have Vacated"}
          </Button>
          <Button onClick={closeModal} disabled={isRequesting2}>Cancel</Button>
        </DialogActions>
      </Dialog>

      {/* Verify Vacated (staff) */}
      <Dialog open={!!cancelTarget && modalMode === "verify_vacated"} onClose={closeModal}>
        <DialogTitle>{`Verify ${memberName} Has Vacated`}</DialogTitle>
        <DialogContent>
          <Typography gutterBottom>
            Have you checked that rental <strong>{cancelTarget?.number}</strong> is empty?
          </Typography>
          <Typography variant="body2" color="textSecondary">
            Verifying ends {memberName}'s rental, tells them it has ended, and returns the space to the available pool.
          </Typography>
          <ErrorMessage error={activeError} />
        </DialogContent>
        <DialogActions>
          <Button variant="contained" color="secondary" disabled={isRequesting2}
            onClick={handleVerifyVacated}>
            {isRequesting2 ? "Processing..." : "Verify Vacated"}
          </Button>
          <Button onClick={closeModal} disabled={isRequesting2}>Cancel</Button>
        </DialogActions>
      </Dialog>
    </Grid>
  );
};

export default withQueryContext(MemberRentalsList);
