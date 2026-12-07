import { OrderEditor } from "@/components/features/catalog/order-editor";

import { loadOrderEditor } from "../load-editor";

export const metadata = {
  title: "Pedido · VeloxCourt",
};

export default async function PedidoPage({
  params,
}: {
  params: Promise<{ clubSlug: string; orderId: string }>;
}) {
  const { clubSlug, orderId } = await params;
  const data = await loadOrderEditor(clubSlug, orderId);

  return (
    <OrderEditor
      clubSlug={clubSlug}
      clubName={data.clubName}
      products={data.products}
      types={data.types}
      order={data.order}
      today={data.today}
    />
  );
}
