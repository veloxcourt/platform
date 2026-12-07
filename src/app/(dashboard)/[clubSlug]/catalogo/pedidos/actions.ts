"use server";

import { revalidatePath } from "next/cache";

import {
  AuthenticationError,
  AuthorizationError,
  requireClubModuleAccess,
} from "@/lib/auth/access";
import {
  purchaseOrderSchema,
  type PurchaseOrderDetail,
  type PurchaseOrderValues,
} from "@/modules/catalog/domain/purchase-order";
import {
  createPurchaseOrder,
  deletePurchaseOrder,
  getPurchaseOrder,
  setPurchaseOrderItemPurchased,
  updatePurchaseOrder,
  type PurchaseOrderDeleteResult,
  type PurchaseOrderSaveResult,
} from "@/modules/catalog/infrastructure/purchase-orders";

async function clubIdForCatalog(
  clubSlug: string,
): Promise<{ ok: true; clubId: string } | { ok: false; error: string }> {
  try {
    const access = await requireClubModuleAccess(clubSlug, "catalogo");
    return { ok: true, clubId: access.club.id };
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return { ok: false, error: "Debes iniciar sesión." };
    }
    if (error instanceof AuthorizationError) {
      return { ok: false, error: "No tenés permiso para editar el catálogo." };
    }
    throw error;
  }
}

function revalidateOrders(clubSlug: string, orderId?: string) {
  revalidatePath(`/${clubSlug}/catalogo/pedidos`);
  if (orderId) revalidatePath(`/${clubSlug}/catalogo/pedidos/${orderId}`);
}

export async function getPurchaseOrderAction(
  clubSlug: string,
  orderId: string,
): Promise<
  { ok: true; order: PurchaseOrderDetail } | { ok: false; error: string }
> {
  const access = await clubIdForCatalog(clubSlug);
  if (!access.ok) return access;
  const order = await getPurchaseOrder(access.clubId, orderId);
  if (!order) return { ok: false, error: "Pedido no encontrado." };
  return { ok: true, order };
}

export async function savePurchaseOrderAction(
  clubSlug: string,
  orderId: string | null,
  values: PurchaseOrderValues,
): Promise<PurchaseOrderSaveResult> {
  const parsed = purchaseOrderSchema.safeParse(values);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Datos inválidos",
    };
  }

  const access = await clubIdForCatalog(clubSlug);
  if (!access.ok) return access;

  const result = orderId
    ? await updatePurchaseOrder(access.clubId, orderId, parsed.data)
    : await createPurchaseOrder(access.clubId, parsed.data);
  if (result.ok) revalidateOrders(clubSlug, result.id);
  return result;
}

export async function setPurchaseOrderItemPurchasedAction(
  clubSlug: string,
  orderId: string,
  productId: string,
  purchased: boolean,
): Promise<PurchaseOrderDeleteResult> {
  if (!productId || typeof purchased !== "boolean") {
    return { ok: false, error: "Datos inválidos" };
  }
  const access = await clubIdForCatalog(clubSlug);
  if (!access.ok) return access;
  const result = await setPurchaseOrderItemPurchased(
    access.clubId,
    orderId,
    productId,
    purchased,
  );
  if (result.ok) revalidateOrders(clubSlug, orderId);
  return result;
}

export async function deletePurchaseOrderAction(
  clubSlug: string,
  orderId: string,
): Promise<PurchaseOrderDeleteResult> {
  const access = await clubIdForCatalog(clubSlug);
  if (!access.ok) return access;

  const result = await deletePurchaseOrder(access.clubId, orderId);
  if (result.ok) revalidateOrders(clubSlug, orderId);
  return result;
}
