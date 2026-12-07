import { notFound } from "next/navigation";

import { OrdersList } from "@/components/features/catalog/orders-list";
import { enforceClubModulePage } from "@/lib/auth/access";
import { getBookingRepository } from "@/modules/bookings/infrastructure/repository";
import { listPurchaseOrders } from "@/modules/catalog/infrastructure/purchase-orders";

export const metadata = {
  title: "Pedidos · VeloxCourt",
};

export default async function PedidosPage({
  params,
}: {
  params: Promise<{ clubSlug: string }>;
}) {
  const { clubSlug } = await params;
  await enforceClubModulePage(clubSlug, "catalogo");

  const repo = getBookingRepository();
  const club = await repo.getClubBySlug(clubSlug);
  if (!club) notFound();

  const orders = await listPurchaseOrders(club.id);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {club.name} · pedidos de mercadería
      </p>
      <OrdersList clubSlug={clubSlug} orders={orders} />
    </div>
  );
}
