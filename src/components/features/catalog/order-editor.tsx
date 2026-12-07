"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Trash2 } from "lucide-react";
import { toast } from "sonner";

import {
  deletePurchaseOrderAction,
  savePurchaseOrderAction,
  setPurchaseOrderItemPurchasedAction,
} from "@/app/(dashboard)/[clubSlug]/catalogo/pedidos/actions";
import { RecipeProductPicker } from "@/components/features/catalog/recipe-product-picker";
import { ProductThumb } from "@/components/features/catalog/product-thumb";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  isIsoDate,
  parseOrderQuantity,
  roundOrderQuantity,
  type PurchaseOrderDetail,
} from "@/modules/catalog/domain/purchase-order";
import type {
  ProductListItem,
  ProductType,
} from "@/modules/catalog/domain/types";

type DraftItem = {
  productId: string;
  name: string;
  code: string | null;
  typeName: string | null;
  supplierName: string | null;
  unit: string;
  quantity: string;
  active: boolean;
  purchased: boolean;
  photoUrl: string | null;
};

type Draft = {
  name: string;
  date: string;
  notes: string;
  items: DraftItem[];
};

function draftFrom(order: PurchaseOrderDetail | null, today: string): Draft {
  if (!order) {
    return { name: "", date: today, notes: "", items: [] };
  }
  return {
    name: order.name,
    date: order.date,
    notes: order.notes,
    items: order.items.map((item) => ({
      productId: item.productId,
      name: item.productName,
      code: item.productCode,
      typeName: item.typeName,
      supplierName: item.supplierName,
      unit: item.unit,
      quantity: String(item.quantity),
      active: item.active,
      purchased: item.purchased,
      photoUrl: item.photoUrl,
    })),
  };
}

function draftKey(draft: Draft): string {
  return JSON.stringify({
    name: draft.name.trim(),
    date: draft.date,
    notes: draft.notes.trim(),
    items: draft.items.map((item) => ({
      productId: item.productId,
      quantity: parseOrderQuantity(item.quantity) ?? item.quantity.trim(),
    })),
  });
}

function itemCountLabel(items: DraftItem[]) {
  if (items.length === 0) return "Sumá productos del catálogo.";
  const bought = items.filter((item) => item.purchased).length;
  return `${bought}/${items.length} comprados.`;
}

export function OrderEditor({
  clubSlug,
  clubName,
  products,
  types,
  order,
  today,
}: {
  clubSlug: string;
  clubName: string;
  products: ProductListItem[];
  types: ProductType[];
  order: PurchaseOrderDetail | null;
  today: string;
}) {
  const router = useRouter();
  const [isSaving, startSave] = useTransition();
  const [isDeleting, startDelete] = useTransition();
  const [, startMark] = useTransition();
  const isPending = isSaving || isDeleting;
  const [draft, setDraft] = useState(() => draftFrom(order, today));
  const [baseline, setBaseline] = useState(() =>
    draftKey(draftFrom(order, today)),
  );
  const desiredPurchased = useRef(new Map<string, boolean>());

  const fieldId = order?.id ?? "nuevo";

  function goBack() {
    if (draftKey(draft) !== baseline) {
      const ok = window.confirm(
        "Hay cambios sin guardar. ¿Volver al listado?",
      );
      if (!ok) return;
    }
    router.push(`/${clubSlug}/catalogo/pedidos`);
  }

  function addProduct(productId: string) {
    const product = products.find((item) => item.id === productId);
    if (!product) return;
    const exists = draft.items.some((item) => item.productId === productId);
    setDraft((current) => {
      const existing = current.items.find((item) => item.productId === productId);
      if (!existing) {
        return {
          ...current,
          items: [
            ...current.items,
            {
              productId,
              name: product.name,
              code: product.code,
              typeName: product.typeName,
              supplierName: product.supplierName,
              unit: product.unit,
              quantity: "1",
              active: product.active,
              purchased: false,
              photoUrl: product.photoUrl,
            },
          ],
        };
      }
      return {
        ...current,
        items: current.items.map((item) => {
          if (item.productId !== productId) return item;
          const next = roundOrderQuantity(
            (parseOrderQuantity(item.quantity) ?? 0) + 1,
          );
          return { ...item, quantity: String(next) };
        }),
      };
    });
    if (exists) toast.success(`Se sumó 1 a ${product.name}`);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.getElementById(`pedido-item-${productId}`)?.scrollIntoView({
          block: "nearest",
        });
      });
    });
  }

  function setQuantity(productId: string, quantity: string) {
    setDraft((current) => ({
      ...current,
      items: current.items.map((item) =>
        item.productId === productId ? { ...item, quantity } : item,
      ),
    }));
  }

  function setPurchased(productId: string, purchased: boolean) {
    const previous = draft.items.find(
      (item) => item.productId === productId,
    )?.purchased;
    if (previous === undefined || previous === purchased) return;
    desiredPurchased.current.set(productId, purchased);
    setDraft((current) => ({
      ...current,
      items: current.items.map((item) =>
        item.productId === productId ? { ...item, purchased } : item,
      ),
    }));
    if (!order) return;
    startMark(async () => {
      const result = await setPurchaseOrderItemPurchasedAction(
        clubSlug,
        order.id,
        productId,
        purchased,
      );
      if (desiredPurchased.current.get(productId) !== purchased) return;
      if (!result.ok) {
        desiredPurchased.current.set(productId, previous);
        setDraft((current) => ({
          ...current,
          items: current.items.map((item) =>
            item.productId === productId
              ? { ...item, purchased: previous }
              : item,
          ),
        }));
        toast.error("No se pudo marcar el ítem", { description: result.error });
      }
    });
  }

  function removeItem(productId: string) {
    setDraft((current) => ({
      ...current,
      items: current.items.filter((item) => item.productId !== productId),
    }));
  }

  function save() {
    if (!draft.name.trim()) {
      toast.error("El pedido necesita un nombre");
      return;
    }
    if (!isIsoDate(draft.date)) {
      toast.error("La fecha no es válida");
      return;
    }

    const items: { productId: string; quantity: number; purchased: boolean }[] =
      [];
    for (const item of draft.items) {
      const quantity = parseOrderQuantity(item.quantity);
      if (quantity == null) {
        toast.error("Revisá las cantidades", {
          description: `${item.name} necesita una cantidad mayor a 0.`,
        });
        return;
      }
      items.push({ productId: item.productId, quantity, purchased: item.purchased });
    }

    const snapshot = draftKey(draft);
    startSave(async () => {
      const result = await savePurchaseOrderAction(clubSlug, order?.id ?? null, {
        name: draft.name,
        date: draft.date,
        notes: draft.notes,
        items,
      });
      if (!result.ok) {
        toast.error("No se pudo guardar", { description: result.error });
        return;
      }
      setBaseline(snapshot);
      if (!order) {
        toast.success("Pedido creado");
        router.replace(`/${clubSlug}/catalogo/pedidos/${result.id}`);
        return;
      }
      toast.success("Pedido guardado");
      router.refresh();
    });
  }

  function removeOrder() {
    if (!order) return;
    const ok = window.confirm(
      `¿Eliminar el pedido ${order.name}?\n\nEsta acción no se puede deshacer.`,
    );
    if (!ok) return;
    startDelete(async () => {
      const result = await deletePurchaseOrderAction(clubSlug, order.id);
      if (!result.ok) {
        toast.error("No se pudo eliminar", { description: result.error });
        return;
      }
      toast.success("Pedido eliminado");
      router.push(`/${clubSlug}/catalogo/pedidos`);
    });
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm text-muted-foreground">
            {clubName} · pedido de mercadería
          </p>
          <Button variant="outline" onClick={goBack} disabled={isPending}>
            <ArrowLeft className="size-4" /> Volver
          </Button>
        </div>
        {order && (
          <Button
            variant="destructive"
            onClick={removeOrder}
            disabled={isPending}
          >
            <Trash2 className="size-4" /> Eliminar
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{order ? order.name : "Nuevo pedido"}</CardTitle>
          <CardDescription>{itemCountLabel(draft.items)}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`${fieldId}-name`}>Nombre</Label>
              <Input
                id={`${fieldId}-name`}
                value={draft.name}
                maxLength={120}
                autoComplete="off"
                placeholder="Ej: Pedido semanal"
                disabled={isPending}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${fieldId}-date`}>Fecha</Label>
              <Input
                id={`${fieldId}-date`}
                type="date"
                value={draft.date}
                disabled={isPending}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    date: event.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor={`${fieldId}-notes`}>Observación</Label>
              <textarea
                id={`${fieldId}-notes`}
                value={draft.notes}
                maxLength={1000}
                rows={3}
                disabled={isPending}
                placeholder="Opcional"
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    notes: event.target.value,
                  }))
                }
                className="min-h-20 w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
              />
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <div>
              <h2 className="text-sm font-medium">Ítems</h2>
              <p className="text-sm text-muted-foreground">
                Buscá un producto del catálogo para sumarlo. Si ya está, se
                incrementa la cantidad. Marcá Comprado a medida que lo vas
                consiguiendo.
              </p>
            </div>
            <div className={isPending ? "pointer-events-none opacity-60" : undefined}>
              <RecipeProductPicker
                products={products}
                types={types}
                excludeIds={[]}
                onPick={addProduct}
              />
            </div>

            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[44rem] text-sm">
                <thead className="border-b bg-muted text-left text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="w-20 px-3 py-2 font-medium">
                      Comprado
                    </th>
                    <th scope="col" className="px-3 py-2 font-medium">
                      Producto
                    </th>
                    <th scope="col" className="px-3 py-2 font-medium">
                      Código
                    </th>
                    <th scope="col" className="px-3 py-2 font-medium">
                      Tipo
                    </th>
                    <th scope="col" className="px-3 py-2 font-medium">
                      Proveedor
                    </th>
                    <th scope="col" className="px-3 py-2 font-medium">
                      Cantidad
                    </th>
                    <th scope="col" className="w-12 px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {draft.items.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-3 py-8 text-center text-muted-foreground"
                      >
                        Todavía no hay ítems. Sumá el primero desde el catálogo.
                      </td>
                    </tr>
                  ) : (
                    draft.items.map((item) => (
                      <tr
                        key={item.productId}
                        id={`pedido-item-${item.productId}`}
                        className={cn(
                          "border-b last:border-b-0",
                          item.purchased && "bg-muted/40",
                        )}
                      >
                        <td className="px-3 py-2">
                          <Checkbox
                            checked={item.purchased}
                            disabled={isPending}
                            onCheckedChange={(value) =>
                              setPurchased(item.productId, value === true)
                            }
                            aria-label={
                              item.purchased
                                ? `Desmarcar ${item.name}`
                                : `Marcar ${item.name} como comprado`
                            }
                          />
                        </td>
                        <td className="max-w-[16rem] px-3 py-2">
                          <div className="flex items-center gap-2">
                            <ProductThumb src={item.photoUrl} alt={item.name} />
                            <span className="min-w-0">
                              <span
                                className={cn(
                                  "line-clamp-2 font-medium",
                                  item.purchased &&
                                    "text-muted-foreground line-through",
                                )}
                                title={item.name}
                              >
                                {item.name}
                              </span>
                              {!item.active && (
                                <span className="block text-xs text-muted-foreground">
                                  Inactivo
                                </span>
                              )}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {item.code || "—"}
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {item.typeName || "—"}
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {item.supplierName || "—"}
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <Input
                              type="text"
                              inputMode="decimal"
                              aria-label={`Cantidad de ${item.name}`}
                              value={item.quantity}
                              disabled={isPending}
                              onChange={(event) =>
                                setQuantity(item.productId, event.target.value)
                              }
                              className="w-24"
                            />
                            <span className="text-xs text-muted-foreground">
                              {item.unit}
                            </span>
                          </div>
                        </td>
                        <td className="px-2 py-1">
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            disabled={isPending}
                            onClick={() => removeItem(item.productId)}
                            aria-label={`Quitar ${item.name}`}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              onClick={save}
              disabled={isPending || !draft.name.trim()}
            >
              {isSaving ? "Guardando..." : "Guardar pedido"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
