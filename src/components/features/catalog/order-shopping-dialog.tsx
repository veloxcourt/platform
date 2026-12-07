"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import {
  getPurchaseOrderAction,
  setPurchaseOrderItemPurchasedAction,
} from "@/app/(dashboard)/[clubSlug]/catalogo/pedidos/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ProductThumb } from "@/components/features/catalog/product-thumb";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  formatOrderDate,
  type PurchaseOrderDetail,
  type PurchaseOrderItemLine,
} from "@/modules/catalog/domain/purchase-order";

const SELECT_CLASS =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

function uniqueNames(
  items: PurchaseOrderItemLine[],
  pick: (item: PurchaseOrderItemLine) => string | null,
) {
  const names = new Set<string>();
  let hasEmpty = false;
  for (const item of items) {
    const name = pick(item);
    if (name) names.add(name);
    else hasEmpty = true;
  }
  return {
    names: [...names].sort((a, b) => a.localeCompare(b, "es")),
    hasEmpty,
  };
}

export function OrderShoppingDialog({
  clubSlug,
  orderId,
  onOpenChange,
  onPurchasedCount,
}: {
  clubSlug: string;
  orderId: string | null;
  onOpenChange: (open: boolean) => void;
  onPurchasedCount: (orderId: string, purchasedCount: number) => void;
}) {
  const [order, setOrder] = useState<PurchaseOrderDetail | null>(null);
  const [loading, setLoading] = useState(orderId != null);
  const [error, setError] = useState<string | null>(null);
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const desiredPurchased = useRef(new Map<string, boolean>());

  useEffect(() => {
    if (!orderId) return;
    let cancelled = false;
    getPurchaseOrderAction(clubSlug, orderId).then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        setOrder(null);
        setError(result.error);
      } else {
        setOrder(result.order);
        setError(null);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [clubSlug, orderId]);

  const suppliers = useMemo(
    () => uniqueNames(order?.items ?? [], (item) => item.supplierName),
    [order],
  );
  const types = useMemo(
    () => uniqueNames(order?.items ?? [], (item) => item.typeName),
    [order],
  );

  const visible = useMemo(() => {
    if (!order) return [];
    return order.items.filter((item) => {
      if (supplierFilter === "none" && item.supplierName) return false;
      if (
        supplierFilter !== "all" &&
        supplierFilter !== "none" &&
        item.supplierName !== supplierFilter
      ) {
        return false;
      }
      if (typeFilter === "none" && item.typeName) return false;
      if (
        typeFilter !== "all" &&
        typeFilter !== "none" &&
        item.typeName !== typeFilter
      ) {
        return false;
      }
      return true;
    });
  }, [order, supplierFilter, typeFilter]);

  const purchasedCount = order?.items.filter((item) => item.purchased).length ?? 0;

  function setPurchased(item: PurchaseOrderItemLine, purchased: boolean) {
    if (!order || item.purchased === purchased) return;
    const previous = item.purchased;
    desiredPurchased.current.set(item.productId, purchased);
    const nextItems = order.items.map((line) =>
      line.productId === item.productId ? { ...line, purchased } : line,
    );
    setOrder({ ...order, items: nextItems });
    onPurchasedCount(
      order.id,
      nextItems.filter((line) => line.purchased).length,
    );

    const orderIdNow = order.id;
    setPurchaseOrderItemPurchasedAction(
      clubSlug,
      orderIdNow,
      item.productId,
      purchased,
    ).then((result) => {
      if (desiredPurchased.current.get(item.productId) !== purchased) return;
      if (result.ok) return;
      desiredPurchased.current.set(item.productId, previous);
      setOrder((current) => {
        if (!current || current.id !== orderIdNow) return current;
        const reverted = current.items.map((line) =>
          line.productId === item.productId
            ? { ...line, purchased: previous }
            : line,
        );
        onPurchasedCount(
          orderIdNow,
          reverted.filter((line) => line.purchased).length,
        );
        return { ...current, items: reverted };
      });
      toast.error("No se pudo marcar el ítem", { description: result.error });
    });
  }

  return (
    <Dialog open={orderId != null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{order?.name ?? "Pedido"}</DialogTitle>
          <DialogDescription>
            {order
              ? `${formatOrderDate(order.date)} · ${purchasedCount}/${order.items.length} comprados`
              : "Ítems para comprar"}
          </DialogDescription>
        </DialogHeader>

        {loading && (
          <p className="text-sm text-muted-foreground">Cargando ítems...</p>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}

        {order && !loading && (
          <div className="flex flex-col gap-3">
            {order.notes && (
              <p className="text-sm text-muted-foreground">{order.notes}</p>
            )}

            {order.items.length > 0 && (
              <div className="grid gap-2 sm:grid-cols-2">
                <select
                  className={SELECT_CLASS}
                  aria-label="Filtrar por proveedor"
                  value={supplierFilter}
                  onChange={(event) => setSupplierFilter(event.target.value)}
                >
                  <option value="all">Todos los proveedores</option>
                  {suppliers.hasEmpty && (
                    <option value="none">Sin proveedor</option>
                  )}
                  {suppliers.names.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
                <select
                  className={SELECT_CLASS}
                  aria-label="Filtrar por tipo de producto"
                  value={typeFilter}
                  onChange={(event) => setTypeFilter(event.target.value)}
                >
                  <option value="all">Todos los tipos</option>
                  {types.hasEmpty && <option value="none">Sin tipo</option>}
                  {types.names.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {order.items.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Este pedido no tiene ítems.
              </p>
            ) : visible.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Ningún ítem coincide con los filtros.
              </p>
            ) : (
              <ul className="flex max-h-[50vh] flex-col gap-1 overflow-y-auto">
                {visible.map((item) => (
                  <li key={item.productId}>
                    <div
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2",
                        item.purchased && "bg-muted/50",
                      )}
                      onClick={() => setPurchased(item, !item.purchased)}
                    >
                      <Checkbox
                        className="mt-1"
                        checked={item.purchased}
                        onClick={(event) => event.stopPropagation()}
                        onCheckedChange={(value) =>
                          setPurchased(item, value === true)
                        }
                        aria-label={
                          item.purchased
                            ? `Desmarcar ${item.productName}`
                            : `Marcar ${item.productName} como comprado`
                        }
                      />
                      <ProductThumb
                        src={item.photoUrl}
                        alt={item.productName}
                        className="size-10"
                      />
                      <span className="min-w-0 flex-1">
                        <span
                          className={cn(
                            "block font-medium",
                            item.purchased &&
                              "text-muted-foreground line-through",
                          )}
                        >
                          {item.productName}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {item.quantity} {item.unit}
                          {item.typeName ? ` · ${item.typeName}` : ""}
                          {item.supplierName ? ` · ${item.supplierName}` : ""}
                        </span>
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex justify-end">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cerrar
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
