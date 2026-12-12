import * as React from "react";
import {
  Alert, Box, Button, CircularProgress, Divider, Paper, Stack, ToggleButton, ToggleButtonGroup, Typography,
} from "@mui/material";
import CheckIcon from "@mui/icons-material/Check";
import { getTour, Tour, TourFloor, TourShop, TourTool } from "api/tour";
import FloorMap, { MapMarker, MapShape } from "ui/toolCheckouts/FloorMap";
import { centroid, floorLabel, FULL_FLOOR_BOX, paddedBox, Point, withMinSpan } from "ui/toolCheckouts/floorMapGeometry";
import { unionBoundingBox } from "ui/toolCheckouts/locationGeometry";
import { colorForKind, FALLBACK_NESTED_COLOR, TOOL_MARKER_COLOR } from "ui/toolCheckouts/locationKinds";
import TourToolDialog from "./TourToolDialog";
import useTourRead from "./useTourRead";

const floors: TourFloor[] = ["1", "2"];
const buttonSx = { minHeight: 44, textTransform: "none", maxWidth: "100%" };
interface View {
  floor: TourFloor;
  shop?: TourShop;
  revision: number;
}

// A shop may span floors. Prefer the current map when possible, then
// its home floor, then the first floor where the shop has geometry.
function floorForShop(tour: Tour, shop: TourShop, current: TourFloor) {
  const mapped = tour.locations.filter(l => l.shopId === shop.id).map(l => l.floorName);
  if (mapped.includes(current)) return current;
  if (!mapped.length || mapped.includes(shop.floorName)) return shop.floorName;
  return mapped[0];
}

function mapLayers(tour: Tour, { floor, shop }: View, zoom: (shop: TourShop) => void,
  select: (tools: TourTool[]) => void) {
  const shops = new Map(tour.shops.map(s => [s.id, s]));
  const tools = new Map(tour.tools.map(t => [t.id, t]));
  const locations = tour.locations.filter(l =>
    l.floorName === floor && (shop ? l.shopId === shop.id : !l.parentId));
  const shapes: MapShape[] = [];
  const markers: MapMarker[] = [];

  for (const location of locations) {
    const owner = shops.get(location.shopId);
    if (!owner) continue;
    const here = shop ? location.toolIds.map(id => tools.get(id)).filter(t => t?.shopId === shop.id) : [];
    const label = here.length ? here.map(t => t.name).join(", ") : owner.name;
    const onClick = !shop ? () => zoom(owner) : here.length ? () => select(here) : undefined;
    const color = !location.parentId ? owner.color : here.length ? TOOL_MARKER_COLOR :
      colorForKind(location.kind, FALLBACK_NESTED_COLOR);
    const { id, shapePoints, icon, xPct, yPct } = location;
    let position: Point | undefined;
    if (shapePoints?.length >= 3) {
      shapes.push({ id, points: shapePoints, color, label, onClick, opacity: location.parentId ? 0.55 : 0.35 });
      if (icon || here.length) position = centroid(shapePoints);
    } else if (xPct != null && yPct != null) {
      position = { x: xPct, y: yPct };
    }
    // Empty storage locations can still have icons. Once zoomed in, only
    // display markers that lead to a visible tool or shared tool chooser.
    if (position && onClick) markers.push({ id, ...position, color, icon, label, onClick });
  }

  const bounds = shop && unionBoundingBox(locations);
  const fitBox = bounds ? withMinSpan(paddedBox(bounds), 30) : FULL_FLOOR_BOX;
  return { shapes, markers, fitBox };
}

function TourMap({ tour: catalog }: { tour: Tour }) {
  // A location can be assigned to a floor before it is drawn. Only drawn
  // locations determine which floor to open and which tools have markers.
  const tour = React.useMemo(() => {
    const locations = catalog.locations.filter(l => l.shapePoints?.length >= 3 || (l.xPct != null && l.yPct != null));
    const mapped = new Set(locations.map(l => l.id));
    return { ...catalog, locations, tools: catalog.tools.map(t => mapped.has(t.locationId) ? t : { ...t, locationId: null }) };
  }, [catalog]);
  const [view, setView] = React.useState<View>({ floor: "1", revision: 0 });
  const { floor, shop } = view;
  const [selection, select] = React.useState<TourTool[]>([]);
  const heading = React.useRef<HTMLHeadingElement>(null);
  const showFloor = (floor: TourFloor) => setView(current => ({ floor, revision: current.revision + 1 }));
  const zoom = React.useCallback((shop: TourShop) => {
    // A repeat click deliberately refits the shop after manual panning.
    setView(current => ({ shop, floor: floorForShop(tour, shop, current.floor), revision: current.revision + 1 }));
    heading.current?.focus();
  }, [tour]);
  const layers = React.useMemo(() => mapLayers(tour, view, zoom, select), [tour, view, zoom]);
  const shopTools = shop ? tour.tools.filter(t => t.shopId === shop.id) : [];
  const mapLabel = `${shop?.name || "All shops"}, ${floorLabel(floor)}`;

  return <>
    <Stack direction="row" useFlexGap sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}>
      <ToggleButtonGroup size="small" exclusive value={floor} aria-label="Floor"
        onChange={(_, value) => { if (value) showFloor(value); }}>
        {floors.map(name => <ToggleButton sx={buttonSx} key={name} value={name}>{floorLabel(name)}</ToggleButton>)}
      </ToggleButtonGroup>
      <Button sx={buttonSx} onClick={() => showFloor(floor)}>Show entire floor</Button>
    </Stack>
    <Box>
      <Typography component="h2" variant="h6" ref={heading} tabIndex={-1} sx={{ scrollMarginTop: 12 }}>
        {mapLabel}
      </Typography>
      <Typography color="text.secondary" variant="body2" sx={{ mb: 1 }}>
        {shop ? "Select a tool marker or a tool name below to see details." :
          "Select a shop on the map or in the list below to explore its tools."}
      </Typography>
      <FloorMap {...layers} floorName={floor} fitKey={String(view.revision)} label={mapLabel} zoomAnimation={false} />
    </Box>
    {shop && <Box>
      <Typography component="h2" variant="h6">Tools in {shop.name}</Typography>
      {shopTools.length ? <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", gap: 1, mt: 1 }}>
        {shopTools.map(tool => <Button key={tool.id} variant="outlined" sx={buttonSx} onClick={() => select([tool])}>
          {tool.name}{!tool.locationId ? " (Not on the map yet)" : tool.floorName !== floor ? ` (${floorLabel(tool.floorName)})` : ""}
        </Button>)}
      </Stack> : <Typography>No tools are listed for this shop.</Typography>}
    </Box>}
    <Divider />
    <Box>
      <Typography component="h2" variant="h6">Shops</Typography>
      <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", gap: 1, mt: 1 }}>
        {tour.shops.map(entry => <Button key={entry.id} variant="outlined" aria-pressed={entry.id === shop?.id}
          endIcon={entry.id === shop?.id ? <CheckIcon /> : undefined}
          sx={{ ...buttonSx, borderColor: entry.id === shop?.id ? "primary.main" : "divider" }}
          onClick={() => zoom(entry)}>
          <Box component="span" aria-hidden="true" sx={{ width: 16, height: 16, flexShrink: 0, mr: 1,
            bgcolor: entry.color, borderRadius: 1, border: 1, borderColor: "text.secondary" }} />
          {entry.name}
        </Button>)}
      </Stack>
    </Box>
    {!!selection.length && <TourToolDialog tools={selection} onSelect={select} onClose={() => select([])} />}
  </>;
}

export default function TourPage() {
  const { data, failed, retry } = useTourRead(getTour);
  return <Paper component="section" aria-labelledby="tour-heading" sx={{ maxWidth: 720, mx: "auto", my: 3, p: { xs: 1.5, sm: 3 }, overflowWrap: "anywhere" }}>
    <Stack spacing={2}>
      <Typography id="tour-heading" component="h1" variant="h4">Virtual makerspace tour</Typography>
      {failed ? <Alert severity="error" action={<Button onClick={retry}>Retry</Button>}>
        The tour could not be loaded.
      </Alert> : !data ? <CircularProgress aria-label="Loading tour" /> :
        !data.shops.length ? <Typography>No shops are available for the tour.</Typography> :
          <TourMap tour={data} />}
    </Stack>
  </Paper>;
}
