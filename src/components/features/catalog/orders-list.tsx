"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { deletePurchaseOrderAction } from "@/app/(dashboard)/[clubSlug]/catalogo/pedidos/actions";
import { OrderShoppingDialog } from "@/components/features/catalog/order-shopping-dialog";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { normalizeText } from "@/components/features/turnos/player-combobox";
import {
  formatOrderDate,
  type PurchaseOrderListItem,
} from "@/modules/catalog/domain/purchase-order";

function purchaseProgress(order: PurchaseOrderListItem) {
  if (order.itemCount === 0) return "Sin ítems";
  return `${order.purchasedCount}/${order.itemCount}`;
}

export function OrdersList({
  clubSlug,
  orders,
}: {
  clubSlug: string;
  orders: PurchaseOrderListItem[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [purchasedCounts, setPurchasedCounts] = useState<Record<string, number>>(
    {},
  );
  const [quickId, setQuickId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const rows = useMemo(
    () =>
      orders.map((order) =>
        order.id in purchasedCounts
          ? { ...order, purchasedCount: purchasedCounts[order.id] ?? 0 }
          : order,
      ),
    [orders, purchasedCounts],
  );

  const filtered = useMemo(() => {
    const q = normalizeText(query);
    if (!q) return rows;
    return rows.filter(
      (order) =>
        normalizeText(order.name).includes(q) ||
        normalizeText(order.notes).includes(q),
    );
  }, [rows, query]);

  function openOrder(id: string) {
    router.push(`/${clubSlug}/catalogo/pedidos/${id}`);
  }

  function remove(order: PurchaseOrderListItem) {
    const ok = window.confirm(
      `¿Eliminar el pedido ${order.name}?\n\nEsta acción no se puede deshacer.`,
    );
    if (!ok) return;
    startTransition(async () => {
      const result = await deletePurchaseOrderAction(clubSlug, order.id);
      if (!result.ok) {
        toast.error("No se pudo eliminar", { description: result.error });
        return;
      }
      toast.success("Pedido eliminado");
      router.refresh();
    });
  }

  return (
    <>
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
        <div>
          <CardTitle>Pedidos</CardTitle>
          <CardDescription>
            {orders.length === 1 ? "1 pedido" : `${orders.length} pedidos`}
          </CardDescription>
        </div>
        <Button
          onClick={() => router.push(`/${clubSlug}/catalogo/pedidos/nuevo`)}
        >
          <Plus className="size-4" /> Nuevo pedido
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {rows.length > 0 && (
          <div className="relative max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-8"
              placeholder="Buscar por nombre u observación..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        )}

        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[36rem] text-sm">
            <thead className="border-b bg-muted text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  Nombre
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Fecha
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Observación
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Comprados
                </th>
                <th scope="col" className="w-20 px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-3 py-10 text-center text-muted-foreground"
                  >
                    {rows.length === 0
                      ? "Todavía no hay pedidos. Creá el primero con Nuevo pedido."
                      : "Ningún pedido coincide con la búsqueda."}
                  </td>
                </tr>
              ) : (
                filtered.map((order) => (
                  <tr
                    key={order.id}
                    className="cursor-pointer border-b last:border-b-0 hover:bg-muted/40"
                    onClick={() => setQuickId(order.id)}
                  >
                    <td className="px-3 py-2 font-medium">{order.name}</td>
                    <td className="whitespace-nowrap px-3 py-2">
                      {formatOrderDate(order.date)}
                    </td>
                    <td className="max-w-xs px-3 py-2 text-muted-foreground">
                      <span
                        className="line-clamp-2"
                        title={order.notes || undefined}
                      >
                        {order.notes || "—"}
                      </span>
                    </td>
                    <td
                      className="whitespace-nowrap px-3 py-2"
                      title={
                        order.itemCount === 0
                          ? undefined
                          : `${order.purchasedCount} de ${order.itemCount} comprados`
                      }
                    >
                      {purchaseProgress(order)}
                    </td>
                    <td
                      className="px-2 py-1"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <div className="flex justify-end">
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          onClick={() => openOrder(order.id)}
                          aria-label={`Abrir pedido ${order.name}`}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          disabled={isPending}
                          onClick={() => remove(order)}
                          aria-label={`Eliminar pedido ${order.name}`}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
    <OrderShoppingDialog
      key={quickId ?? "cerrado"}
      clubSlug={clubSlug}
      orderId={quickId}
      onOpenChange={(open) => {
        if (!open) setQuickId(null);
      }}
      onPurchasedCount={(orderId, purchasedCount) => {
        setPurchasedCounts((current) => ({
          ...current,
          [orderId]: purchasedCount,
        }));
      }}
    />
  </>
  );
}
