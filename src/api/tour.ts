export type TourFloor = "1" | "2";

export interface TourShop {
  id: string;
  name: string;
  color: string;
  floorName: TourFloor;
}

export interface TourLocation {
  id: string;
  shopId: string;
  floorName: TourFloor;
  parentId: string | null;
  kind: string | null;
  icon: string | null;
  xPct: number | null;
  yPct: number | null;
  shapePoints: { x: number; y: number }[] | null;
  toolIds: string[];
}

export interface TourTool {
  id: string;
  name: string;
  shopId: string;
  floorName: TourFloor;
  locationId: string | null;
}

export interface Tour {
  shops: TourShop[];
  locations: TourLocation[];
  tools: TourTool[];
}

export interface TourToolDetails {
  id: string;
  name: string;
  shopName: string;
  description: string | null;
  requestorAnnotation: string | null;
  photoUrl: string | null;
  open: boolean;
  outOfService: boolean;
  shopOutOfService: boolean;
  reservable: boolean;
  prerequisiteNames: string[];
  reservationPrerequisiteNames: string[];
  checkoutTrainingPlanUrl: string | null;
  wikiUrl: string | null;
  checkedOut?: boolean;
  requestCheckoutUrl?: string;
  gdriveId?: string;
  bounties: { title: string; url: string | null }[];
}

async function read<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { credentials: "include", cache: "no-store", signal });
  if (!response.ok) throw new Error("Tour unavailable");
  return response.json();
}

export const getTour = (signal: AbortSignal) => read<Tour>("/api/tour", signal);

export const getTourTool = (id: string, signal: AbortSignal) =>
  read<TourToolDetails>(`/api/tour/tools/${encodeURIComponent(id)}`, signal);
