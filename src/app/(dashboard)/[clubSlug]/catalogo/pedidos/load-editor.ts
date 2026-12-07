import { notFound } from "next/navigation";

import { enforceClubModulePage } from "@/lib/auth/access";
import { getBookingRepository } from "@/modules/bookings/infrastructure/repository";
import { todayIsoInTimeZone } from "@/modules/catalog/domain/purchase-order";
import { getPurchaseOrder } from "@/modules/catalog/infrastructure/purchase-orders";

export async function loadOrderEditor(clubSlug: string, orderId?: string) {
  await enforceClubModulePage(clubSlug, "catalogo");
  const repo = getBookingRepository();
  const club = await repo.getClubBySlug(clubSlug);
  if (!club) notFound();

  const [products, types] = await Promise.all([
    repo.listProducts(club.id),
    repo.listProductTypes(club.id),
  ]);

  const order = orderId ? await getPurchaseOrder(club.id, orderId) : null;
  if (orderId && !order) notFound();

  return {
    clubName: club.name,
    products,
    types,
    order,
    today: todayIsoInTimeZone(club.timezone),
  };
}
