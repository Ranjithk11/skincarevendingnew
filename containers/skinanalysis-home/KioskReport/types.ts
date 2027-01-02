export type ReportProduct = {
  id: string;
  name: string;
  imageUrl: string;
  retailPrice: number;
  payablePrice: number;
  discountValue: number;
  slotId?: number;
  slotNumbers: number[];
  volumeLabel: string;
  category: string;
  /** Legacy travel kits paid on kiosk and handed over by an agent. Combos vend from a slot. */
  isTravelKit?: boolean;
};

/** Two-product bundle shown in Build Your Skin Routine. */
export type SkinRoutine = {
  id: string;
  title: string;
  subtitle: string;
  tagline: string;
  icon: string;
  products: [ReportProduct, ReportProduct];
  retailTotal: number;
  payableTotal: number;
  savePercent: number;
};

export type ConcernItem = {
  key: string;
  label: string;
  icon: string;
};

export type ChipTone = {
  bg: string;
  border: string;
  dot: string;
};

export type SkinTypeId = "normal" | "dry" | "oily" | "combination" | "sensitive";

export type HealthRating = {
  rating: string;
  color: string;
  pillBg: string;
};

export type TravelKitFlavor = {
  name: string;
  catalogName: string;
  color: string;
  capColor: string;
  imageUrl: string;
  productId: string;
  unitPrice: number;
  weight: string;
  description: string;
  productUse: string;
};

export type TravelKit = {
  id: string;
  title: string;
  /** Checkout / handover name (spreadsheet product title). */
  fullName: string;
  price: number;
  priceRange: string;
  headerBg: string;
  accent: string;
  /** Optional legacy icon id; prefer imageUrl for kit cards. */
  icon?: string;
  imageUrl: string;
  flavorA: TravelKitFlavor;
  flavorB: TravelKitFlavor;
  volumeLabel: string;
};
