import * as React from "react";
import { Link as RouterLink } from "react-router-dom";
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, Link, Stack, Typography,
} from "@mui/material";
import { getTourTool, TourTool } from "api/tour";
import CheckoutTrainingPlanLink from "ui/toolCheckouts/CheckoutTrainingPlanLink";
import { isSafeWebUrl } from "ui/utils/isSafeWebUrl";
import useTourRead from "./useTourRead";

function ToolDetails({ id }: { id: string }) {
  const load = React.useCallback((signal: AbortSignal) => getTourTool(id, signal), [id]);
  const { data: tool, failed, retry } = useTourRead(load);
  const [photoFailed, setPhotoFailed] = React.useState(false);

  if (failed) return <Alert severity="error" action={<Button onClick={retry}>Retry</Button>}>
    Tool details are unavailable.
  </Alert>;
  if (!tool) return <CircularProgress aria-label="Loading tool details" />;

  return <Stack spacing={2}>
    {tool.photoUrl && (photoFailed
      ? <Alert severity="warning" action={<Button onClick={() => { setPhotoFailed(false); retry(); }}>Retry</Button>}>
          Photo unavailable.
        </Alert>
      : <Box component="img" src={tool.photoUrl} alt={tool.name} onError={() => setPhotoFailed(true)}
          sx={{ width: "100%", maxHeight: 280, objectFit: "contain" }} />)}
    {tool.shopOutOfService && <Alert severity="warning">
      {tool.shopName} is out of service. Reservations are unavailable.
    </Alert>}
    <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", gap: 1 }}>
      <Chip label={tool.outOfService ? "Out of service" : "In service"}
        color={tool.outOfService ? "warning" : "success"} variant="outlined" />
      <Chip label={tool.reservable ? "Reservable" : "Not reservable"} variant="outlined" />
      {tool.open && <Chip label="No checkout required" />}
    </Stack>
    {tool.description && <Typography sx={{ whiteSpace: "pre-wrap" }}>{tool.description}</Typography>}
    {tool.requestorAnnotation && <Box>
      <Typography component="h3" variant="subtitle2">Annotation for requestors</Typography>
      <Typography sx={{ whiteSpace: "pre-wrap" }}>{tool.requestorAnnotation}</Typography>
    </Box>}
    <Box>
      <Typography>Checkout prerequisites: {tool.prerequisiteNames.join(", ") || "None"}</Typography>
      {tool.reservable && <Typography>
        Reservation prerequisites: {tool.reservationPrerequisiteNames.join(", ") || "None"}
      </Typography>}
    </Box>
    {typeof tool.checkedOut === "boolean" && !tool.open && <Box>
      <Typography>{tool.checkedOut ? "You are checked out on this tool." : "You are not checked out on this tool."}</Typography>
      {!tool.checkedOut && tool.requestCheckoutUrl &&
        <Link component={RouterLink as React.ElementType} to={tool.requestCheckoutUrl}>Request checkout</Link>}
    </Box>}
    {tool.bounties.length > 0 && <Box>
      <Typography component="h3" variant="subtitle2">Bounty available:</Typography>
      <Box component="ul" sx={{ pl: 3, my: 0 }}>
        {tool.bounties.map(({ title, url }, index) => <li key={index}>
          {url === "/volunteer/bounties" ? <Link href={url}>{title}</Link>
            : url && /^\/volunteer\/tasks\/[\w-]+$/.test(url)
              ? <Link component={RouterLink as React.ElementType} to={url}>{title}</Link>
              : title}
        </li>)}
      </Box>
    </Box>}
    <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", gap: 1.5, alignItems: "center" }}>
      <CheckoutTrainingPlanLink url={tool.checkoutTrainingPlanUrl} />
      {isSafeWebUrl(tool.wikiUrl) &&
        <Link href={tool.wikiUrl} target="_blank" rel="noopener noreferrer">Wiki</Link>}
      {tool.gdriveId &&
        <Link href={`https://drive.google.com/drive/folders/${encodeURIComponent(tool.gdriveId)}`}
          target="_blank" rel="noopener noreferrer">GDrive ID: {tool.gdriveId}</Link>}
    </Stack>
  </Stack>;
}

interface Props {
  tools: TourTool[];
  onClose: () => void;
  onSelect: (tools: TourTool[]) => void;
}

export default function TourToolDialog({ tools, onClose, onSelect }: Props) {
  const tool = tools.length === 1 ? tools[0] : null;
  return <Dialog open fullWidth maxWidth="sm" onClose={onClose} aria-labelledby="tour-tool-title"
    sx={{ overflowWrap: "anywhere" }}>
    <DialogTitle id="tour-tool-title">{tool ? tool.name : "Choose a tool"}</DialogTitle>
    <DialogContent dividers>
      {tool ? <ToolDetails key={tool.id} id={tool.id} /> :
        <Stack spacing={1}>
          {tools.map(choice => <Button key={choice.id} variant="outlined" onClick={() => onSelect([choice])}>
            {choice.name}
          </Button>)}
        </Stack>}
    </DialogContent>
    <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
  </Dialog>;
}
