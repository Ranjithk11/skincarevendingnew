import type { TravelKit } from "./types";

export const KIOSK_WIDTH = 720;
export const KIOSK_HEIGHT = 1280;

/** Page / layout tokens (720×1280 CSS-pixel target). */
export const PAGE_PADDING_X = 32;
export const SECTION_GAP = 10;
export const CARD_GAP = 10;
export const RADIUS_LG = "14px";
export const RADIUS_MD = "10px";
export const RADIUS_SM = "7px";

export const REPORT_GREEN = "#2F5D46";
export const REPORT_GREEN_DARK = "#244A38";
export const REPORT_BORDER = "#d7e5da";
export const REPORT_MUTED = "#6B7280";
export const REPORT_LIGHT_GREEN = "#edf6ed";

/** Travel kits need staff handoff — only sellable during these IST hours. */
export const TRAVEL_KIT_AVAILABLE_FROM_HOUR_IST = 7; // 12:00 PM inclusive
export const TRAVEL_KIT_AVAILABLE_UNTIL_HOUR_IST = 19; // 7:00 PM exclusive (hidden 7 PM → 7 AM)

/** Typography (kiosk report sections — not Scan to Pay). */
export const TITLE_SIZE = 26;
export const HEADING_SIZE = 20;
export const BODY_SIZE = 18;
export const SMALL_SIZE = 16;

/** Kept for ScanToPaySection (do not change that section’s look). */
export const MIN_FONT = 20;
export const TITLE_FONT = 26;
export const HEADING_WEIGHT = 700;

export const LOGO_WIDTH = 250;
export const LOGO_HEIGHT = 66;

/** Section heights / key dimensions. */
export const HEADER_HEIGHT = 100;
export const ANALYSIS_SECTION_HEIGHT = 210;
export const SCAN_PHOTO_WIDTH = 190;
export const SCAN_PHOTO_HEIGHT = 200;
export const HEALTH_BADGE_WIDTH = 325;
export const HEALTH_BADGE_HEIGHT = 48;
export const HEALTH_STATUS_FONT = 22;
export const CONCERN_ICON_SIZE = 45;
export const CONCERN_LABEL_FONT = 12;
export const SUMMARY_MIN_HEIGHT = 64;
export const PRODUCT_CARD_HEIGHT = 200;
export const PRODUCT_IMAGE_WIDTH = 110;
export const PRODUCT_IMAGE_HEIGHT = 118;
export const PRODUCT_CHECKBOX_SIZE = 22;
export const TRAVEL_CARD_HEIGHT = 182;
export const TRAVEL_GRID_GAP = 8;
/** Skin routine cards match recommended product card height. */
export const ROUTINE_CARD_HEIGHT = PRODUCT_CARD_HEIGHT;
export const ROUTINE_PRODUCT_IMG = 72;

const INDUSHEMP_FLAVORS = {
  beetroot: {
    name: "Beetroot & Rose",
    catalogName: "IndusHemp Beetroot & Rose Lip Balm",
    color: "#D46A86",
    capColor: "#A34462",
    imageUrl:
      "https://skin-care--products.s3.eu-north-1.amazonaws.com/3Brands/Hemp+Beetroot+%26+Rose+Lip+Balm.jpeg",
    productId: "products/84549104",
    unitPrice: 199,
    weight: "5g",
    description:
      "Helps moisturise and nourish dry, chapped lips while keeping them soft and smooth. Beetroot and rose-inspired ingredients help give lips a naturally healthy-looking appearance.",
    productUse:
      "Apply a small amount evenly over your lips whenever they feel dry. Use regularly throughout the day to maintain soft, moisturised and comfortable lips.",
  },
  annatto: {
    name: "Annatto & Orange",
    catalogName: "IndusHemp Annatto & Orange Lip Balm",
    color: "#E8923F",
    capColor: "#C46B1C",
    imageUrl:
      "https://skin-care--products.s3.eu-north-1.amazonaws.com/3Brands/Hemp+Annatto+%26+Orange+Lip+Balm.jpeg",
    productId: "products/84549201",
    unitPrice: 199,
    weight: "5g",
    description:
      "Helps hydrate and protect dry lips while improving their softness and smoothness. Orange and annatto-inspired ingredients provide antioxidant care and help maintain healthy-looking lips.",
    productUse:
      "Apply an even layer over clean, dry lips whenever needed. Reapply throughout the day, especially when lips feel dry or dehydrated.",
  },
  coffee: {
    name: "Cocoa & Coffee",
    catalogName: "IndusHemp Cocoa & Coffee Lip Balm",
    color: "#7A5238",
    capColor: "#543626",
    imageUrl:
      "https://skin-care--products.s3.eu-north-1.amazonaws.com/3Brands/Hemp+Cocoa+%26+Coffee+Lip+Balm.jpeg",
    productId: "products/84549372",
    unitPrice: 199,
    weight: "5g",
    description:
      "Helps nourish and moisturise dry lips while improving their smoothness and softness. Cocoa and coffee-inspired ingredients provide antioxidant care and help maintain healthy-looking lips.",
    productUse:
      "Gently apply the balm over your lips to provide moisture and nourishment. Reapply throughout the day whenever your lips feel dry or rough.",
  },
  vanilla: {
    name: "Just Hemp & Vanilla",
    catalogName: "IndusHemp Just Hemp & Vanilla Lip Balm",
    color: "#E6D19A",
    capColor: "#C4A86A",
    imageUrl:
      "https://skin-care--products.s3.eu-north-1.amazonaws.com/3Brands/Just+Hemp+%26+Vanilla+Lip+Balm.jpeg",
    productId: "products/84549289",
    unitPrice: 199,
    weight: "5g",
    description:
      "Helps deeply moisturise and nourish dry, chapped lips while improving softness and smoothness. The vanilla-inspired formula provides a comforting lip-care experience and helps maintain hydrated lips.",
    productUse:
      "Apply a thin layer directly onto your lips whenever required. Use daily and reapply as needed to keep lips soft, smooth and moisturised.",
  },
  liquorice: {
    name: "Liquorice & Mint",
    catalogName: "IndusHemp Liquorice & Mint Lip Balm",
    color: "#3F9A82",
    capColor: "#28705D",
    imageUrl:
      "https://skin-care--products.s3.eu-north-1.amazonaws.com/3Brands/Hemp+Liquorice+%26+Mint+Lip+Balm.jpeg",
    productId: "products/84549439",
    unitPrice: 199,
    weight: "5g",
    description:
      "Helps moisturise dry lips and maintain their softness and smoothness. Liquorice and mint-inspired ingredients provide a refreshing lip-care experience while helping lips look healthy and nourished.",
    productUse:
      "Apply evenly over your lips whenever they feel dry or dehydrated. Reapply as needed throughout the day to maintain comfortable, soft and moisturised lips.",
  },
};

function indushempCombo(
  id: string,
  flavorA: (typeof INDUSHEMP_FLAVORS)[keyof typeof INDUSHEMP_FLAVORS],
  flavorB: (typeof INDUSHEMP_FLAVORS)[keyof typeof INDUSHEMP_FLAVORS]
): TravelKit {
  return {
    id,
    title: `${flavorA.name} + ${flavorB.name}`,
    fullName: `${flavorA.catalogName} + ${flavorB.catalogName}`,
    price: 399,
    priceRange: "₹399",
    headerBg: "#F3F7F1",
    accent: "#2F5D46",
    imageUrl: flavorA.imageUrl,
    flavorA,
    flavorB,
    volumeLabel: "2 × 5g",
  };
}

/** Indushemp lip-balm pairs shown in the kiosk combo slider. Each packed pair vends as one product. */
export const TRAVEL_KITS: TravelKit[] = [
  indushempCombo("indushemp-beetroot-annatto", INDUSHEMP_FLAVORS.beetroot, INDUSHEMP_FLAVORS.annatto),
  indushempCombo("indushemp-beetroot-coffee", INDUSHEMP_FLAVORS.beetroot, INDUSHEMP_FLAVORS.coffee),
  indushempCombo("indushemp-beetroot-vanilla", INDUSHEMP_FLAVORS.beetroot, INDUSHEMP_FLAVORS.vanilla),
  indushempCombo("indushemp-annatto-vanilla", INDUSHEMP_FLAVORS.annatto, INDUSHEMP_FLAVORS.vanilla),
  indushempCombo("indushemp-annatto-coffee", INDUSHEMP_FLAVORS.annatto, INDUSHEMP_FLAVORS.coffee),
  indushempCombo("indushemp-coffee-liquorice", INDUSHEMP_FLAVORS.coffee, INDUSHEMP_FLAVORS.liquorice),
  indushempCombo("indushemp-coffee-vanilla", INDUSHEMP_FLAVORS.coffee, INDUSHEMP_FLAVORS.vanilla),
];

export const CANONICAL_CONCERNS: Array<{
  keys: string[];
  label: string;
  icon: string;
}> = [
  { keys: ["acne", "pimple", "breakout"], label: "Acne", icon: "mdi:circle-double" },
  {
    keys: ["dark circle", "dark_circle", "darkcircles", "under eye", "undereye"],
    label: "Dark Circles",
    icon: "mdi:eye-outline",
  },
  {
    keys: ["pigment", "melasma", "dark spot", "dyschromia", "spots"],
    label: "Pigmentation",
    icon: "mdi:dots-hexagon",
  },
  {
    keys: ["uneven", "texture", "tone"],
    label: "Uneven Skin",
    icon: "mdi:dots-grid",
  },
  {
    keys: ["quality", "dull", "radiance", "moisture", "hydration"],
    label: "Skin Quality",
    icon: "mdi:shimmer",
  },
  {
    keys: ["wrinkle", "fine line", "fineline", "aging"],
    label: "Wrinkles",
    icon: "mdi:waves",
  },
];

export const FALLBACK_SUMMARY =
  "Pigmentation and dark circles are primary concerns. Brightening, hydration, and SPF are recommended.";
