import { Prisma } from "@prisma/client";

import { ensureRuntimeSchema, prisma } from "@/lib/prisma";
import {
  roundOrderQuantity,
  type PurchaseOrderDetail,
  type PurchaseOrderListItem,
  type PurchaseOrderValues,
} from "@/modules/catalog/domain/purchase-order";

export type PurchaseOrderSaveResult =
  | { ok: true; id: string }
  | { ok: false; error: string };

export type PurchaseOrderDeleteResult =
  | { ok: true }
  | { ok: false; error: string };

class PurchaseOrderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PurchaseOrderError";
  }
}

function toDbDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function fromDbDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function prismaCode(error: unknown): string | null {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : null;
  }
  return null;
}

function normalizeItems(items: PurchaseOrderValues["items"]) {
  const normalized: Array<{
    productId: string;
    quantity: number;
    sortOrder: number;
    purchased: boolean;
  }> = [];
  for (const [index, item] of items.entries()) {
    const quantity = roundOrderQuantity(item.quantity);
    if (quantity <= 0) {
      return {
        ok: false as const,
        error: "La cantidad tiene que ser mayor a 0.",
      };
    }
    normalized.push({
      productId: item.productId,
      quantity,
      sortOrder: index,
      purchased: item.purchased,
    });
  }
  return { ok: true as const, items: normalized };
}

async function assertClubProducts(
  tx: Prisma.TransactionClient,
  clubId: string,
  productIds: string[],
) {
  if (productIds.length === 0) return;
  const found = await tx.product.findMany({
    where: { clubId, id: { in: productIds } },
    select: { id: true },
  });
  if (found.length !== productIds.length) {
    throw new PurchaseOrderError(
      "Hay productos que ya no están en el catálogo.",
    );
  }
}

export async function listPurchaseOrders(
  clubId: string,
): Promise<PurchaseOrderListItem[]> {
  await ensureRuntimeSchema();
  const rows = await prisma.purchaseOrder.findMany({
    where: { clubId },
    orderBy: [{ date: "desc" }, { name: "asc" }],
    include: { items: { select: { purchased: true } } },
  });
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    date: fromDbDate(row.date),
    notes: row.notes,
    itemCount: row.items.length,
    purchasedCount: row.items.filter((item) => item.purchased).length,
  }));
}

export async function getPurchaseOrder(
  clubId: string,
  id: string,
): Promise<PurchaseOrderDetail | null> {
  await ensureRuntimeSchema();
  const row = await prisma.purchaseOrder.findFirst({
    where: { id, clubId },
    include: {
      items: {
        orderBy: { sortOrder: "asc" },
        include: {
          product: { include: { type: true, supplier: true } },
        },
      },
    },
  });
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    date: fromDbDate(row.date),
    notes: row.notes,
    items: row.items.map((item) => ({
      productId: item.productId,
      productName: item.product.name,
      productCode: item.product.code,
      typeName: item.product.type?.name ?? null,
      supplierName: item.product.supplier?.name ?? null,
      unit: item.product.unit,
      quantity: item.quantity,
      active: item.product.active,
      purchased: item.purchased,
      photoUrl: item.product.photoUrl,
    })),
  };
}

async function writePurchaseOrder(
  clubId: string,
  orderId: string | null,
  values: PurchaseOrderValues,
): Promise<PurchaseOrderSaveResult> {
  const normalized = normalizeItems(values.items);
  if (!normalized.ok) return normalized;

  try {
    const id = await prisma.$transaction(async (tx) => {
      await assertClubProducts(
        tx,
        clubId,
        normalized.items.map((item) => item.productId),
      );

      let savedId = orderId;
      if (savedId) {
        const updated = await tx.purchaseOrder.updateMany({
          where: { id: savedId, clubId },
          data: {
            name: values.name,
            date: toDbDate(values.date),
            notes: values.notes,
          },
        });
        if (updated.count === 0) {
          throw new PurchaseOrderError("Pedido no encontrado.");
        }
        await tx.purchaseOrderItem.deleteMany({ where: { orderId: savedId } });
      } else {
        const created = await tx.purchaseOrder.create({
          data: {
            clubId,
            name: values.name,
            date: toDbDate(values.date),
            notes: values.notes,
          },
        });
        savedId = created.id;
      }

      if (normalized.items.length > 0) {
        await tx.purchaseOrderItem.createMany({
          data: normalized.items.map((item) => ({
            orderId: savedId!,
            productId: item.productId,
            quantity: item.quantity,
            sortOrder: item.sortOrder,
            purchased: item.purchased,
          })),
        });
      }

      return savedId;
    });
    return { ok: true, id };
  } catch (error) {
    if (error instanceof PurchaseOrderError) {
      return { ok: false, error: error.message };
    }
    const code = prismaCode(error);
    if (code === "P2002") {
      return { ok: false, error: "Hay productos repetidos en el pedido." };
    }
    if (code === "P2003" || code === "P2025") {
      return {
        ok: false,
        error: "Hay productos que ya no están en el catálogo.",
      };
    }
    throw error;
  }
}

export async function createPurchaseOrder(
  clubId: string,
  values: PurchaseOrderValues,
): Promise<PurchaseOrderSaveResult> {
  await ensureRuntimeSchema();
  return writePurchaseOrder(clubId, null, values);
}

export async function updatePurchaseOrder(
  clubId: string,
  id: string,
  values: PurchaseOrderValues,
): Promise<PurchaseOrderSaveResult> {
  await ensureRuntimeSchema();
  return writePurchaseOrder(clubId, id, values);
}

export async function setPurchaseOrderItemPurchased(
  clubId: string,
  orderId: string,
  productId: string,
  purchased: boolean,
): Promise<PurchaseOrderDeleteResult> {
  await ensureRuntimeSchema();
  const order = await prisma.purchaseOrder.findFirst({
    where: { id: orderId, clubId },
    select: { id: true },
  });
  if (!order) return { ok: false, error: "Pedido no encontrado." };
  await prisma.purchaseOrderItem.updateMany({
    where: { orderId, productId },
    data: { purchased },
  });
  return { ok: true };
}

export async function deletePurchaseOrder(
  clubId: string,
  id: string,
): Promise<PurchaseOrderDeleteResult> {
  await ensureRuntimeSchema();
  const result = await prisma.purchaseOrder.deleteMany({
    where: { id, clubId },
  });
  if (result.count === 0) {
    return { ok: false, error: "Pedido no encontrado." };
  }
  return { ok: true };
}
