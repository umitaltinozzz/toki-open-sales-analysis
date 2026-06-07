export type MarketStatus = "available" | "missing";
export type MarketSource = "floor" | "floor_estimated" | "district" | "missing";
export type RentMarketSource = "floor" | "district" | "missing";

export type Precision =
  | "project"
  | "neighborhood"
  | "town"
  | "village"
  | "district"
  | "city"
  | "unknown";

export type Opportunity = {
  unitId: string;
  projectId: string;
  pdf: string;
  pdfUrl: string;
  tender: string;
  title: string;
  city: string;
  district: string;
  place: string | null;
  placeType: string | null;
  lat: number | null;
  lng: number | null;
  precision: Precision;
  confidence: number;
  rooms: string | null;
  floor: string | null;
  block: string | null;
  grossM2: number | null;
  netM2: number | null;
  salePrice: number | null;
  pdfUnitPriceM2: number | null;
  marketUnitPriceM2: number | null;
  marketBaseUnitPriceM2: number | null;
  marketFloorUnitPriceM2: number | null;
  marketRentUnitPriceM2: number | null;
  marketBaseRentUnitPriceM2: number | null;
  marketFloorRentUnitPriceM2: number | null;
  marketRentPrice: number | null;
  estimatedRentPrice: number | null;
  marketAmortization: number | null;
  marketRentSource: RentMarketSource;
  marketRentSourceLevel: string | null;
  marketSource: MarketSource;
  marketFloorBucket: string | null;
  marketFloorLabel: string | null;
  marketSourceLevel: string | null;
  marketFloorMultiplier: number | null;
  marketFloorMultiplierSampleCount: number | null;
  estimatedMarketPrice: number | null;
  deltaPercent: number | null;
  unitDeltaPercent: number | null;
  marketStatus: MarketStatus;
  marketRentStatus: MarketStatus;
};

export type PaymentAlternative = {
  sale_price?: number;
  discounted_sale_price?: number;
  down_payment_rate?: number;
  down_payment?: number;
  term_months?: number;
  installment?: number;
};

export type UnitDetail = {
  unitId: string;
  rowNo: number | string | null;
  bbNo: string | null;
  ada: string | null;
  parsel: string | null;
  blockType: string | null;
  block: string | null;
  floor: string | null;
  door: string | null;
  rooms: string | null;
  grossM2: number | null;
  netM2: number | null;
  direction: string | null;
  salePrice: number | null;
  pdfUnitPriceM2: number | null;
  marketUnitPriceM2: number | null;
  marketBaseUnitPriceM2: number | null;
  marketFloorUnitPriceM2: number | null;
  marketRentUnitPriceM2: number | null;
  marketBaseRentUnitPriceM2: number | null;
  marketFloorRentUnitPriceM2: number | null;
  marketRentPrice: number | null;
  estimatedRentPrice: number | null;
  marketAmortization: number | null;
  marketRentSource: RentMarketSource;
  marketRentSourceLevel: string | null;
  marketSource: MarketSource;
  marketFloorBucket: string | null;
  marketFloorLabel: string | null;
  marketSourceLevel: string | null;
  marketFloorMultiplier: number | null;
  marketFloorMultiplierSampleCount: number | null;
  estimatedMarketPrice: number | null;
  deltaPercent: number | null;
  unitDeltaPercent: number | null;
  marketStatus: MarketStatus;
  marketRentStatus: MarketStatus;
  alternatives: Record<string, PaymentAlternative>;
};

export type ProjectDetail = {
  projectId: string;
  pdf: string;
  pdfUrl: string;
  title: string;
  tender: string;
  city: string;
  district: string;
  description: string;
  location: {
    city: string;
    district: string;
    place: string | null;
    placeType: string | null;
    lat: number | null;
    lng: number | null;
    precision: Precision;
    confidence: number;
    source: string;
    query: string;
    matchedName: string;
  };
  summary: {
    unit_count?: number;
    room_counts?: Record<string, number>;
    floor_counts?: Record<string, number>;
    avg_gross_m2?: number | null;
    avg_unit_price_m2?: number | null;
    min_sale_price?: number | null;
    max_sale_price?: number | null;
  };
  market: {
    sourceId: string;
    tender: string;
    city: string;
    district: string;
    sourceLevel: string;
    trendMonth: string | null;
    saleUnitM2: number | null;
    rentUnitM2: number | null;
    salePrice: number | null;
    rentPrice: number | null;
    amortization: number | null;
    url: string | null;
    fetchedAt: string | null;
  } | null;
  marketStatus: MarketStatus;
  units: UnitDetail[];
};

export type MapSummary = {
  generatedFrom: string;
  projectCount: number;
  unitCount: number;
  marketStatus: Record<string, number>;
  cities: MapCity[];
  locations: MapLocation[];
};

export type MapCity = {
  city: string;
  lat: number | null;
  lng: number | null;
  projectCount: number;
  unitCount: number;
  precision: Record<string, number>;
  market: Record<string, number>;
};

export type MapLocation = {
  locationId: string;
  city: string;
  district: string;
  place: string | null;
  placeType: string | null;
  lat: number | null;
  lng: number | null;
  projectCount: number;
  unitCount: number;
  precision: Record<string, number>;
  market: Record<string, number>;
  projects: Array<{
    projectId: string;
    pdf: string;
    pdfUrl: string;
    title: string;
    tender: string;
    unitCount: number;
    marketStatus: MarketStatus;
  }>;
};
