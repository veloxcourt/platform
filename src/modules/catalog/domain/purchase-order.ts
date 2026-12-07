import { z } from "zod";

/// Pedido de mercadería. La cantidad de cada ítem está en la unidad del producto.

const MONTHS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
] as const;

export function isIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function todayIsoInTimeZone(timeZone: string): string {
  const zone = timeZone.trim() || "America/Argentina/Buenos_Aires";
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Argentina/Buenos_Aires",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  }
}

/// Fecha estable para server y cliente (evita diferencias de locale).
export function formatOrderDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  const month = MONTHS[Number(match[2]) - 1] ?? match[2];
  return `${match[3]} ${month} ${match[1]}`;
}

export function roundOrderQuantity(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function parseOrderQuantity(raw: string): number | null {
  const normalized = raw.trim().replace(",", ".");
  if (!normalized) return null;
  const value = Number(normalized);
  if (!Number.isFinite(value) || value <= 0 || value > 1_000_000) return null;
  const rounded = roundOrderQuantity(value);
  return rounded > 0 ? rounded : null;
}

export const purchaseOrderItemSchema = z.object({
  productId: z.string().min(1),
  quantity: z
    .number()
    .positive("La cantidad tiene que ser mayor a 0")
    .max(1_000_000),
  purchased: z.boolean().default(false),
});

export const purchaseOrderSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Nombre requerido")
      .max(120, "Máximo 120 caracteres"),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida")
      .refine(isIsoDate, "Fecha inválida"),
    notes: z.string().trim().max(1000, "Máximo 1000 caracteres").default(""),
    items: z
      .array(purchaseOrderItemSchema)
      .max(300, "Máximo 300 ítems")
      .superRefine((items, ctx) => {
        const seen = new Set<string>();
        for (const [index, item] of items.entries()) {
          if (seen.has(item.productId)) {
            ctx.addIssue({
              code: "custom",
              message: "Hay productos repetidos en el pedido.",
              path: [index, "productId"],
            });
          }
          seen.add(item.productId);
        }
      }),
  });

export type PurchaseOrderValues = z.infer<typeof purchaseOrderSchema>;

export interface PurchaseOrderListItem {
  id: string;
  name: string;
  date: string;
  notes: string;
  itemCount: number;
  purchasedCount: number;
}

export interface PurchaseOrderItemLine {
  productId: string;
  productName: string;
  productCode: string | null;
  typeName: string | null;
  supplierName: string | null;
  unit: string;
  quantity: number;
  active: boolean;
  purchased: boolean;
  photoUrl: string | null;
}

export interface PurchaseOrderDetail {
  id: string;
  name: string;
  date: string;
  notes: string;
  items: PurchaseOrderItemLine[];
}
