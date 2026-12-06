export type Variant = { name: string; note?: string | null; price: number; xtraPrice?: number | null };
// Per-item unit override (H-04): when set, it wins over the service unit.
// Locked truth: Carpet is billed per sq ft, not per piece.
export type Item = { name: string; group?: string | null; price: number; xtraPrice?: number | null; unit?: string | null; variants: Variant[] };
export type Service = {
  slug: string; name: string; tagline?: string | null; cardLine?: string | null;
  description?: string | null; priceFrom: number; unit: string; visible: boolean; items: Item[];
};
export type BasketLine = {
  key: string; serviceSlug: string; serviceName: string; itemName: string;
  groupName?: string | null;
  variantName?: string | null; unit: string; price: number; xtraPrice?: number | null; qty: number;
};
export type Slot = { dateISO: string; dateLabel: string; timeLabel: string; hour: number };
