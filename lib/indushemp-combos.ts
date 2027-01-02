/** Hardcoded Indushemp combo packs for admin slot assignment. */

export const INDUSHEMP_COMBO_CATEGORY = "Indushemp Combo";
export const INDUSHEMP_COMBO_PRICE = 399;
export const INDUSHEMP_COMBO_SLOT = 13;

export type IndushempComboProduct = {
  id: string;
  serial: number;
  name: string;
  category: typeof INDUSHEMP_COMBO_CATEGORY;
  retail_price: number;
  retailPrice: number;
  price: string;
  image_url: string;
  image: string;
};

const BEETROOT_IMAGE =
  "https://skin-care--products.s3.eu-north-1.amazonaws.com/3Brands/Hemp+Beetroot+%26+Rose+Lip+Balm.jpeg";
const ANNATTO_IMAGE =
  "https://skin-care--products.s3.eu-north-1.amazonaws.com/3Brands/Hemp+Annatto+%26+Orange+Lip+Balm.jpeg";
const COFFEE_IMAGE =
  "https://skin-care--products.s3.eu-north-1.amazonaws.com/3Brands/Hemp+Cocoa+%26+Coffee+Lip+Balm.jpeg";

function combo(
  serial: number,
  id: string,
  name: string,
  imageUrl: string
): IndushempComboProduct {
  return {
    id,
    serial,
    name,
    category: INDUSHEMP_COMBO_CATEGORY,
    retail_price: INDUSHEMP_COMBO_PRICE,
    retailPrice: INDUSHEMP_COMBO_PRICE,
    price: `₹${INDUSHEMP_COMBO_PRICE}`,
    image_url: imageUrl,
    image: imageUrl,
  };
}

/** Sheet order 1–7. One combo pack per assignment; typically loaded in slot 13. */
export const INDUSHEMP_COMBOS: IndushempComboProduct[] = [
  combo(1, "indushemp-beetroot-annatto", "Hemp Beetroot Rose & Hemp Annatto Orange Lip Balm", BEETROOT_IMAGE),
  combo(2, "indushemp-beetroot-coffee", "Hemp Beetroot Rose & Hemp Coffee Lip Balm", BEETROOT_IMAGE),
  combo(3, "indushemp-beetroot-vanilla", "Hemp Beetroot Rose & Hemp Vanilla Lip Balm", BEETROOT_IMAGE),
  combo(4, "indushemp-annatto-vanilla", "Hemp Annatto Orange & Hemp Vanilla Lip Balm", ANNATTO_IMAGE),
  combo(5, "indushemp-annatto-coffee", "Hemp Annatto Orange & Hemp Coffee Lip Balm", ANNATTO_IMAGE),
  combo(6, "indushemp-coffee-liquorice", "Hemp Coffee & Hemp Liquorice Mint Lip Balm", COFFEE_IMAGE),
  combo(7, "indushemp-coffee-vanilla", "Hemp Coffee & Hemp Vanilla Lip Balm", COFFEE_IMAGE),
];

export function isIndushempComboId(id: unknown): boolean {
  const value = String(id ?? "").trim();
  return INDUSHEMP_COMBOS.some((comboItem) => comboItem.id === value);
}

export function findIndushempCombo(id: unknown): IndushempComboProduct | undefined {
  const value = String(id ?? "").trim();
  return INDUSHEMP_COMBOS.find((comboItem) => comboItem.id === value);
}

export function searchIndushempCombos(query: string): IndushempComboProduct[] {
  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  if (tokens.length === 0) return INDUSHEMP_COMBOS;
  return INDUSHEMP_COMBOS.filter((comboItem) => {
    const haystack = `${comboItem.serial} ${comboItem.name} ${comboItem.category} hemp combo`.toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}

export type AssignedComboSlot = {
  slotId: number;
  quantity: number;
};

/** Find the slot currently loaded with this combo pack. Prefers slot 13. */
export function findAssignedComboSlot(
  slots: Record<string, { slot_id?: number; product_id?: unknown; quantity?: number }> | null | undefined,
  comboId: string
): AssignedComboSlot | null {
  if (!slots || !comboId) return null;
  const matches: AssignedComboSlot[] = [];
  Object.values(slots).forEach((slot) => {
    if (!slot) return;
    if (String(slot.product_id ?? "") !== comboId) return;
    const slotId = Number(slot.slot_id);
    const quantity = Number(slot.quantity);
    if (!Number.isFinite(slotId) || slotId <= 0) return;
    if (!Number.isFinite(quantity) || quantity <= 0) return;
    matches.push({ slotId, quantity });
  });
  if (matches.length === 0) return null;
  return matches.find((item) => item.slotId === INDUSHEMP_COMBO_SLOT) || matches[0];
}

export function mapAssignedComboSlots(
  slots: Record<string, { slot_id?: number; product_id?: unknown; quantity?: number }> | null | undefined,
  comboIds: string[]
): Record<string, AssignedComboSlot> {
  const assigned: Record<string, AssignedComboSlot> = {};
  comboIds.forEach((comboId) => {
    const slot = findAssignedComboSlot(slots, comboId);
    if (slot) assigned[comboId] = slot;
  });
  return assigned;
}

export function toAdminModalCombo(comboItem: IndushempComboProduct) {
  return {
    id: comboItem.id,
    name: `Combo ${comboItem.serial}: ${comboItem.name}`,
    category: comboItem.category,
    price: comboItem.price,
    originalPrice: comboItem.retailPrice,
    retailPrice: comboItem.retailPrice,
    amount: 0,
    image: comboItem.image,
  };
}
