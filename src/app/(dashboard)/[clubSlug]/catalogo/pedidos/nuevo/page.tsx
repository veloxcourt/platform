import { OrderEditor } from "@/components/features/catalog/order-editor";

import { loadOrderEditor } from "../load-editor";

export const metadata = {
  title: "Nuevo pedido · VeloxCourt",
};

export default async function NuevoPedidoPage({
  params,
}: {
  params: Promise<{ clubSlug: string }>;
}) {
  const { clubSlug } = await params;
  const data = await loadOrderEditor(clubSlug);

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
