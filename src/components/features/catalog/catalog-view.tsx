"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  Search,
  Package,
  Pencil,
  Copy,
  RotateCcw,
  Trash2,
  X,
  GripVertical,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  centsToPesos,
  formatMoney,
  pctToStore,
  pesosToCents,
  storeToPct,
} from "@/lib/money";
import { computePrice } from "@/modules/catalog/domain/pricing";
import { normalizeText } from "@/components/features/turnos/player-combobox";
import type {
  PriceGroup,
  ProductListItem,
  ProductType,
  Supplier,
} from "@/modules/catalog/domain/types";
import type { ProductValues } from "@/modules/catalog/domain/product-schema";
import { ProductFormDialog } from "./product-form-dialog";
import {
  createPriceGroupAction,
  createProductTypeAction,
  createSupplierAction,
  deletePriceGroupAction,
  deleteProductTypeAction,
  deleteSupplierAction,
  getProductAction,
  reorderProductsAction,
  setProductActiveAction,
  setProductShowInClientMenuAction,
  setProductShowInPriceMenuAction,
  updatePriceGroupAction,
  updateProductTypeAction,
  updateSupplierAction,
} from "@/app/(dashboard)/[clubSlug]/catalogo/actions";

const STICKY_GRIP =
  "sticky left-0 z-10 w-8 min-w-8 bg-background px-0.5 py-2 align-middle";
const HEAD_BG =
  "sticky top-0 z-30 bg-[color-mix(in_oklch,var(--muted)_50%,var(--card))] after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-border";
const STICKY_GRIP_HEAD = `${HEAD_BG} left-0 w-8 min-w-8 px-0.5 py-2`;
const STICKY_PHOTO =
  "sticky left-8 z-10 w-14 min-w-14 bg-background py-2 pl-2 align-top";
const STICKY_PHOTO_HEAD = `${HEAD_BG} left-8 w-14 min-w-14 px-2 py-2`;
const STICKY_NAME =
  "sticky left-[5.5rem] z-10 bg-background px-2 py-2 align-top shadow-[4px_0_6px_-2px_rgba(0,0,0,0.06)]";
const STICKY_NAME_HEAD = `${HEAD_BG} left-[5.5rem] px-2 py-2 font-medium shadow-[4px_0_6px_-2px_rgba(0,0,0,0.06)]`;

type ColKey =
  | "name"
  | "code"
  | "type"
  | "group"
  | "supplier"
  | "cost"
  | "price"
  | "pct"
  | "stock";

const COL_WIDTHS_KEY = "catalog-product-col-widths";

const DEFAULT_COL_WIDTHS: Record<ColKey, number> = {
  name: 200,
  code: 110,
  type: 140,
  group: 140,
  supplier: 160,
  cost: 100,
  price: 100,
  pct: 56,
  stock: 64,
};

const MIN_COL_WIDTHS: Record<ColKey, number> = {
  name: 100,
  code: 64,
  type: 80,
  group: 80,
  supplier: 80,
  cost: 72,
  price: 72,
  pct: 40,
  stock: 48,
};

function loadColWidths(): Record<ColKey, number> {
  if (typeof window === "undefined") return { ...DEFAULT_COL_WIDTHS };
  try {
    const raw = localStorage.getItem(COL_WIDTHS_KEY);
    if (!raw) return { ...DEFAULT_COL_WIDTHS };
    const parsed = JSON.parse(raw) as Partial<Record<ColKey, number>>;
    return { ...DEFAULT_COL_WIDTHS, ...parsed };
  } catch {
    return { ...DEFAULT_COL_WIDTHS };
  }
}

function colStyle(width: number): CSSProperties {
  return { width, minWidth: width, maxWidth: width };
}

function moveProduct(
  list: ProductListItem[],
  fromId: string,
  toId: string,
): ProductListItem[] {
  const from = list.findIndex((p) => p.id === fromId);
  const to = list.findIndex((p) => p.id === toId);
  if (from < 0 || to < 0 || from === to) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

function ResizableTh({
  col,
  width,
  onResize,
  className,
  align = "left",
  children,
  title,
}: {
  col: ColKey;
  width: number;
  onResize: (col: ColKey, width: number) => void;
  className?: string;
  align?: "left" | "right" | "center";
  children?: ReactNode;
  title?: string;
}) {
  const onMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startW = width;
      const min = MIN_COL_WIDTHS[col];

      function onMove(ev: MouseEvent) {
        onResize(col, Math.max(min, startW + (ev.clientX - startX)));
      }
      function onUp() {
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      }
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    },
    [col, onResize, width],
  );

  return (
    <th
      className={cn(
        HEAD_BG,
        "select-none px-3 py-2 font-medium",
        align === "right" && "text-right",
        align === "center" && "text-center",
        className,
      )}
      style={colStyle(width)}
      title={title}
    >
      {children}
      <span
        role="separator"
        aria-orientation="vertical"
        aria-label={`Redimensionar columna`}
        onMouseDown={onMouseDown}
        className="absolute inset-y-0 right-0 z-30 w-1.5 cursor-col-resize touch-none hover:bg-primary/30 active:bg-primary/40"
      />
    </th>
  );
}

/** Keeps the grid's horizontal bar on screen while scrolling rows. */
function useGridScrollport() {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const parent = el?.parentElement;
    const scrollParent = el?.closest("main");
    if (!el || !parent || !(scrollParent instanceof HTMLElement)) return;

    const apply = () => {
      const parentRect = scrollParent.getBoundingClientRect();
      const top =
        el.getBoundingClientRect().top -
        parentRect.top +
        scrollParent.scrollTop;
      const available = scrollParent.clientHeight - top - 20;
      const next = `${Math.max(240, Math.floor(available))}px`;
      if (el.style.maxHeight !== next) el.style.maxHeight = next;
    };

    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(parent);
    ro.observe(scrollParent);
    window.addEventListener("resize", apply);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", apply);
    };
  }, []);

  return ref;
}

export function CatalogView({
  clubSlug,
  currency,
  products,
  types,
  priceGroups,
  suppliers,
}: {
  clubSlug: string;
  currency: string;
  products: ProductListItem[];
  types: ProductType[];
  priceGroups: PriceGroup[];
  suppliers: Supplier[];
}) {
  const router = useRouter();
  const gridRef = useGridScrollport();
  const [query, setQuery] = useState("");
  /** Filtro por tipo de venta: all | simple | composite */
  const [saleKind, setSaleKind] = useState<"all" | "simple" | "composite">(
    "all",
  );
  /** Filtro por tipo de producto (`all` | `none` | typeId). */
  const [typeFilter, setTypeFilter] = useState("all");
  const [ordered, setOrdered] = useState(products);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [cloneDefaults, setCloneDefaults] = useState<{
    values: ProductValues;
    photoUrl: string | null;
  } | null>(null);
  const [editing, setEditing] = useState<{
    id: string;
    values: ProductValues;
    photoUrl: string | null;
  } | null>(null);
  const [, startLoad] = useTransition();
  const [isPending, startTransition] = useTransition();
  const [colWidths, setColWidths] = useState(DEFAULT_COL_WIDTHS);

  useEffect(() => {
    setColWidths(loadColWidths());
  }, []);

  useEffect(() => {
    setOrdered(products);
  }, [products]);

  function resizeCol(col: ColKey, width: number) {
    setColWidths((prev) => {
      const next = { ...prev, [col]: width };
      try {
        localStorage.setItem(COL_WIDTHS_KEY, JSON.stringify(next));
      } catch {
        // ignore quota / private mode
      }
      return next;
    });
  }

  const canReorder =
    !normalizeText(query) && saleKind === "all" && typeFilter === "all";

  const filtered = useMemo(() => {
    const q = normalizeText(query);
    return ordered.filter((p) => {
      if (saleKind === "simple" && p.isComposite) return false;
      if (saleKind === "composite" && !p.isComposite) return false;
      if (typeFilter === "none" && p.typeId) return false;
      if (
        typeFilter !== "all" &&
        typeFilter !== "none" &&
        p.typeId !== typeFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        normalizeText(p.name).includes(q) ||
        normalizeText(p.code ?? "").includes(q) ||
        normalizeText(p.priceGroupName ?? "").includes(q) ||
        normalizeText(p.supplierName ?? "").includes(q)
      );
    });
  }, [ordered, query, saleKind, typeFilter]);

  function openEdit(id: string) {
    startLoad(async () => {
      const result = await getProductAction(clubSlug, id);
      if (result.ok) {
        const { photoUrl, ...values } = result.product;
        setEditing({ id, values, photoUrl });
      } else {
        toast.error("No se pudo abrir", { description: result.error });
      }
    });
  }

  function openClone(id: string) {
    startLoad(async () => {
      const result = await getProductAction(clubSlug, id);
      if (result.ok) {
        const { photoUrl, ...values } = result.product;
        // Código vacío: el unique por club no permite duplicarlo.
        setCloneDefaults({
          values: { ...values, code: "" },
          photoUrl,
        });
        setNewOpen(true);
      } else {
        toast.error("No se pudo clonar", { description: result.error });
      }
    });
  }

  function toggleActive(id: string, active: boolean) {
    startTransition(async () => {
      const r = await setProductActiveAction(clubSlug, id, active);
      if (!r.ok) toast.error("Error", { description: r.error });
    });
  }

  function toggleMenu(id: string, showInPriceMenu: boolean) {
    setOrdered((prev) =>
      prev.map((p) => (p.id === id ? { ...p, showInPriceMenu } : p)),
    );
    startTransition(async () => {
      const r = await setProductShowInPriceMenuAction(
        clubSlug,
        id,
        showInPriceMenu,
      );
      if (!r.ok) {
        toast.error("Error", { description: r.error });
        router.refresh();
      }
    });
  }

  function toggleClientMenu(id: string, showInClientMenu: boolean) {
    setOrdered((prev) =>
      prev.map((p) => (p.id === id ? { ...p, showInClientMenu } : p)),
    );
    startTransition(async () => {
      const r = await setProductShowInClientMenuAction(
        clubSlug,
        id,
        showInClientMenu,
      );
      if (!r.ok) {
        toast.error("Error", { description: r.error });
        router.refresh();
      }
    });
  }

  function onDragStart(id: string, e: React.DragEvent) {
    if (!canReorder) {
      e.preventDefault();
      return;
    }
    setDragId(id);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", id);
  }

  function onDragOverRow(id: string, e: React.DragEvent) {
    if (!canReorder) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (overId !== id) setOverId(id);
  }

  function onDropRow(id: string, e: React.DragEvent) {
    e.preventDefault();
    if (!canReorder) return;
    const fromId = e.dataTransfer.getData("text/plain") || dragId;
    if (!fromId || fromId === id) {
      setDragId(null);
      setOverId(null);
      return;
    }
    const next = moveProduct(ordered, fromId, id);
    setOrdered(next);
    setDragId(null);
    setOverId(null);
    startTransition(async () => {
      const r = await reorderProductsAction(
        clubSlug,
        next.map((p) => p.id),
      );
      if (!r.ok) {
        toast.error("No se pudo reordenar", { description: r.error });
        router.refresh();
      }
    });
  }

  function onDragEnd() {
    setDragId(null);
    setOverId(null);
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
          <div>
            <CardTitle>Productos</CardTitle>
            <CardDescription>{products.length} en el catálogo</CardDescription>
          </div>
          <Button
            onClick={() => {
              setCloneDefaults(null);
              setNewOpen(true);
            }}
          >
            <Plus className="size-4" /> Nuevo producto
          </Button>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[12rem] max-w-xs flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-8"
                placeholder="Buscar por nombre o código..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <select
              className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              aria-label="Tipo de venta"
              value={saleKind}
              onChange={(e) =>
                setSaleKind(e.target.value as "all" | "simple" | "composite")
              }
            >
              <option value="all">Todos</option>
              <option value="simple">Individual</option>
              <option value="composite">Conjunto</option>
            </select>
            <select
              className="h-8 max-w-[14rem] rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              aria-label="Tipo de producto"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="all">Todos los tipos</option>
              <option value="none">Sin tipo</option>
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          {!canReorder && (
            <p className="text-xs text-muted-foreground">
              Limpiá la búsqueda y los filtros para reordenar productos.
            </p>
          )}

          <div
            ref={gridRef}
            className="overflow-auto rounded-lg border"
          >
            <table className="w-max min-w-full border-collapse text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className={STICKY_GRIP_HEAD} aria-label="Reordenar" />
                  <th className={STICKY_PHOTO_HEAD} />
                  <ResizableTh
                    col="name"
                    width={colWidths.name}
                    onResize={resizeCol}
                    className={STICKY_NAME_HEAD}
                  >
                    Nombre
                  </ResizableTh>
                  <ResizableTh
                    col="code"
                    width={colWidths.code}
                    onResize={resizeCol}
                  >
                    Código
                  </ResizableTh>
                  <ResizableTh
                    col="type"
                    width={colWidths.type}
                    onResize={resizeCol}
                  >
                    Tipo
                  </ResizableTh>
                  <ResizableTh
                    col="group"
                    width={colWidths.group}
                    onResize={resizeCol}
                  >
                    Grupo
                  </ResizableTh>
                  <ResizableTh
                    col="supplier"
                    width={colWidths.supplier}
                    onResize={resizeCol}
                  >
                    Proveedor
                  </ResizableTh>
                  <ResizableTh
                    col="cost"
                    width={colWidths.cost}
                    onResize={resizeCol}
                    align="right"
                  >
                    Costo
                  </ResizableTh>
                  <ResizableTh
                    col="price"
                    width={colWidths.price}
                    onResize={resizeCol}
                    align="right"
                  >
                    Precio
                  </ResizableTh>
                  <ResizableTh
                    col="pct"
                    width={colWidths.pct}
                    onResize={resizeCol}
                    align="right"
                  >
                    %
                  </ResizableTh>
                  <ResizableTh
                    col="stock"
                    width={colWidths.stock}
                    onResize={resizeCol}
                    align="right"
                  >
                    Stock
                  </ResizableTh>
                  <th
                    className={cn(HEAD_BG, "px-3 py-2 text-center font-medium")}
                    title="Publicar en menú de precios"
                  >
                    Menú
                  </th>
                  <th
                    className={cn(HEAD_BG, "px-3 py-2 text-center font-medium")}
                    title="Publicar en el menú que ve el cliente al escanear el QR"
                  >
                    Cliente
                  </th>
                  <th className={cn(HEAD_BG, "px-3 py-2")} />
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td
                      colSpan={14}
                      className="px-3 py-6 text-center text-muted-foreground"
                    >
                      Sin productos.
                    </td>
                  </tr>
                ) : (
                  filtered.map((p) => {
                    const isDragging = dragId === p.id;
                    const isOver = overId === p.id && dragId !== p.id;
                    return (
                      <tr
                        key={p.id}
                        onDragOver={(e) => onDragOverRow(p.id, e)}
                        onDrop={(e) => onDropRow(p.id, e)}
                        className={cn(
                          "border-b last:border-b-0",
                          !p.active && "opacity-50",
                          isDragging && "opacity-40",
                          isOver && "border-t-2 border-t-primary",
                        )}
                      >
                        <td className={STICKY_GRIP}>
                          <button
                            type="button"
                            draggable={canReorder}
                            disabled={!canReorder}
                            onDragStart={(e) => onDragStart(p.id, e)}
                            onDragEnd={onDragEnd}
                            aria-label="Arrastrar para reordenar"
                            className={cn(
                              "flex items-center justify-center rounded-md p-1 text-muted-foreground",
                              canReorder
                                ? "cursor-grab touch-none hover:bg-muted hover:text-foreground active:cursor-grabbing"
                                : "cursor-not-allowed opacity-40",
                            )}
                          >
                            <GripVertical className="size-4" />
                          </button>
                        </td>
                        <td className={STICKY_PHOTO}>
                          <div className="grid size-8 place-items-center overflow-hidden rounded-md border bg-muted">
                            {p.photoUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={p.photoUrl}
                                alt={p.name}
                                className="size-full object-cover"
                              />
                            ) : (
                              <Package className="size-4 text-muted-foreground" />
                            )}
                          </div>
                        </td>
                        <td
                          className={cn(STICKY_NAME, "font-medium")}
                          style={colStyle(colWidths.name)}
                        >
                          <div
                            className="break-words leading-snug"
                            title={
                              p.isComposite
                                ? `${p.name} (combo)`
                                : `${p.name} · ${p.baseQuantity} ${p.unit}`
                            }
                          >
                            {p.name}
                            {!p.isComposite && (
                              <span className="text-xs text-muted-foreground">
                                {" "}
                                · {p.baseQuantity} {p.unit}
                              </span>
                            )}
                            {p.isComposite && (
                              <span className="text-xs text-muted-foreground">
                                {" "}
                                (combo)
                              </span>
                            )}
                          </div>
                        </td>
                        <td
                          className="truncate px-3 py-2 text-muted-foreground"
                          style={colStyle(colWidths.code)}
                          title={p.code || undefined}
                        >
                          {p.code || "—"}
                        </td>
                        <td
                          className="break-words px-3 py-2 text-muted-foreground"
                          style={colStyle(colWidths.type)}
                          title={p.typeName || undefined}
                        >
                          {p.typeName || "—"}
                        </td>
                        <td
                          className="break-words px-3 py-2 text-muted-foreground"
                          style={colStyle(colWidths.group)}
                          title={p.priceGroupName || undefined}
                        >
                          {p.priceGroupName || "—"}
                        </td>
                        <td
                          className="break-words px-3 py-2 text-muted-foreground"
                          style={colStyle(colWidths.supplier)}
                          title={p.supplierName || undefined}
                        >
                          {p.supplierName || "—"}
                        </td>
                        <td
                          className="px-3 py-2 text-right tabular-nums"
                          style={colStyle(colWidths.cost)}
                        >
                          {formatMoney(p.cost, currency)}
                        </td>
                        <td
                          className="px-3 py-2 text-right font-medium tabular-nums"
                          style={colStyle(colWidths.price)}
                        >
                          {formatMoney(p.price, currency)}
                        </td>
                        <td
                          className="px-3 py-2 text-right tabular-nums text-muted-foreground"
                          style={colStyle(colWidths.pct)}
                        >
                          {storeToPct(p.marginPct).toFixed(0)}%
                        </td>
                        <td
                          className="px-3 py-2 text-right tabular-nums"
                          style={colStyle(colWidths.stock)}
                        >
                          {p.stock}
                        </td>
                        <td className="px-3 py-2 text-center align-middle">
                          <Checkbox
                            checked={p.showInPriceMenu === true}
                            disabled={isPending}
                            onCheckedChange={(v) =>
                              toggleMenu(p.id, v === true)
                            }
                            aria-label={`Publicar ${p.name} en menú de precios`}
                          />
                        </td>
                        <td className="px-3 py-2 text-center align-middle">
                          <Checkbox
                            checked={p.showInClientMenu === true}
                            disabled={isPending}
                            onCheckedChange={(v) =>
                              toggleClientMenu(p.id, v === true)
                            }
                            aria-label={`Publicar ${p.name} en el menú de clientes`}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex justify-end gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openEdit(p.id)}
                            >
                              <Pencil className="size-4" /> Editar
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              title="Clonar producto"
                              aria-label="Clonar producto"
                              onClick={() => openClone(p.id)}
                            >
                              <Copy className="size-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={isPending}
                              onClick={() => toggleActive(p.id, !p.active)}
                            >
                              {p.active ? "Desactivar" : "Activar"}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <PriceGroupsManager
        clubSlug={clubSlug}
        currency={currency}
        groups={priceGroups}
      />

      <SuppliersManager clubSlug={clubSlug} suppliers={suppliers} />

      <TypesManager clubSlug={clubSlug} types={types} />

      <ProductFormDialog
        clubSlug={clubSlug}
        types={types}
        priceGroups={priceGroups}
        suppliers={suppliers}
        products={ordered}
        open={newOpen}
        defaults={cloneDefaults}
        onOpenChange={(o) => {
          setNewOpen(o);
          if (!o) setCloneDefaults(null);
        }}
        onDone={() => setCloneDefaults(null)}
      />
      <ProductFormDialog
        clubSlug={clubSlug}
        types={types}
        priceGroups={priceGroups}
        suppliers={suppliers}
        products={ordered}
        editing={editing}
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        onDone={() => setEditing(null)}
      />
    </div>
  );
}

type GroupDraft = {
  name: string;
  cost: number;
  margin: number;
  rounding: number;
  price: number;
};

function quotedGroupPrice(cost: number, margin: number, rounding: number) {
  return centsToPesos(
    computePrice(
      pesosToCents(cost),
      pctToStore(margin),
      pesosToCents(rounding),
    ),
  );
}

function PriceGroupsManager({
  clubSlug,
  currency,
  groups,
}: {
  clubSlug: string;
  currency: string;
  groups: PriceGroup[];
}) {
  const [draft, setDraft] = useState<GroupDraft>({
    name: "",
    cost: 0,
    margin: 0,
    rounding: 0,
    price: 0,
  });
  const [priceManual, setPriceManual] = useState(false);
  const [isPending, startTransition] = useTransition();

  function patch(
    partial: Partial<GroupDraft>,
    options?: { editPrice?: boolean },
  ) {
    setDraft((prev) => {
      const next = { ...prev, ...partial };
      if (options?.editPrice) return next;
      if (priceManual) return next;
      return {
        ...next,
        price: quotedGroupPrice(next.cost, next.margin, next.rounding),
      };
    });
    if (options?.editPrice) setPriceManual(true);
  }

  function add() {
    const name = draft.name.trim();
    if (!name) return;
    startTransition(async () => {
      const r = await createPriceGroupAction(clubSlug, {
        name,
        cost: pesosToCents(draft.cost),
        marginPct: pctToStore(draft.margin),
        rounding: pesosToCents(draft.rounding),
        price: pesosToCents(draft.price),
      });
      if (r.ok) {
        setDraft({ name: "", cost: 0, margin: 0, rounding: 0, price: 0 });
        setPriceManual(false);
      } else toast.error("Error", { description: r.error });
    });
  }

  function save(id: string, next: GroupDraft) {
    startTransition(async () => {
      const r = await updatePriceGroupAction(clubSlug, id, {
        name: next.name.trim(),
        cost: pesosToCents(next.cost),
        marginPct: pctToStore(next.margin),
        rounding: pesosToCents(next.rounding),
        price: pesosToCents(next.price),
      });
      if (!r.ok) toast.error("Error", { description: r.error });
    });
  }

  function remove(id: string) {
    startTransition(async () => {
      const r = await deletePriceGroupAction(clubSlug, id);
      if (!r.ok) toast.error("No se pudo eliminar", { description: r.error });
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Grupos por precio</CardTitle>
        <CardDescription>
          Cada grupo define costo, ganancia, redondeo y precio de venta. Los
          productos del grupo usan esos cuatro valores. Al cambiar el grupo, se
          actualizan todos.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-col gap-2">
          {groups.length === 0 && (
            <p className="text-sm text-muted-foreground">Sin grupos.</p>
          )}
          {groups.map((g) => (
            <PriceGroupRow
              key={g.id}
              currency={currency}
              group={g}
              disabled={isPending}
              onSave={(next) => save(g.id, next)}
              onRemove={() => remove(g.id)}
            />
          ))}
        </div>
        <div className="flex flex-col gap-3 rounded-lg border p-3">
          <Input
            className="max-w-xs"
            placeholder="Nuevo grupo (ej. Latas)"
            value={draft.name}
            onChange={(e) => patch({ name: e.target.value })}
          />
          <GroupPriceFields
            cost={draft.cost}
            margin={draft.margin}
            rounding={draft.rounding}
            price={draft.price}
            priceManual={priceManual}
            onCost={(cost) => patch({ cost })}
            onMargin={(margin) => patch({ margin })}
            onRounding={(rounding) => patch({ rounding })}
            onPrice={(price) => patch({ price }, { editPrice: true })}
            onResetPrice={() => {
              setPriceManual(false);
              setDraft((prev) => ({
                ...prev,
                price: quotedGroupPrice(prev.cost, prev.margin, prev.rounding),
              }));
            }}
          />
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={add}
              disabled={isPending || !draft.name.trim()}
            >
              <Plus className="size-4" /> Agregar
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function GroupPriceFields({
  cost,
  margin,
  rounding,
  price,
  priceManual,
  onCost,
  onMargin,
  onRounding,
  onPrice,
  onResetPrice,
}: {
  cost: number;
  margin: number;
  rounding: number;
  price: number;
  priceManual: boolean;
  onCost: (value: number) => void;
  onMargin: (value: number) => void;
  onRounding: (value: number) => void;
  onPrice: (value: number) => void;
  onResetPrice: () => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        Costo ($)
        <Input
          type="number"
          min={0}
          step="0.01"
          value={cost}
          onChange={(e) => onCost(Number(e.target.value))}
        />
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        % Ganancia
        <Input
          type="number"
          min={0}
          step="0.01"
          value={margin}
          onChange={(e) => onMargin(Number(e.target.value))}
        />
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        Redondeo ($)
        <Input
          type="number"
          min={0}
          step="1"
          value={rounding}
          onChange={(e) => onRounding(Number(e.target.value))}
        />
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        Precio de venta ($)
        <div className="flex items-center gap-1.5">
          <Input
            type="number"
            min={0}
            step="0.01"
            value={price}
            onChange={(e) => onPrice(Number(e.target.value))}
          />
          {priceManual && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              title="Volver a calcular automáticamente"
              onClick={onResetPrice}
            >
              <RotateCcw className="size-4" />
            </Button>
          )}
        </div>
      </label>
    </div>
  );
}

function PriceGroupRow({
  currency,
  group,
  disabled,
  onSave,
  onRemove,
}: {
  currency: string;
  group: PriceGroup;
  disabled: boolean;
  onSave: (draft: GroupDraft) => void;
  onRemove: () => void;
}) {
  const initial: GroupDraft = {
    name: group.name,
    cost: centsToPesos(group.cost),
    margin: storeToPct(group.marginPct),
    rounding: centsToPesos(group.rounding),
    price: centsToPesos(group.price),
  };
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(initial);
  const [priceManual, setPriceManual] = useState(
    Math.abs(initial.price - quotedGroupPrice(initial.cost, initial.margin, initial.rounding)) > 0.001,
  );

  function patch(
    partial: Partial<GroupDraft>,
    options?: { editPrice?: boolean },
  ) {
    setDraft((prev) => {
      const next = { ...prev, ...partial };
      if (options?.editPrice) return next;
      if (priceManual) return next;
      return {
        ...next,
        price: quotedGroupPrice(next.cost, next.margin, next.rounding),
      };
    });
    if (options?.editPrice) setPriceManual(true);
  }

  if (editing) {
    return (
      <div className="flex flex-col gap-3 rounded-lg border p-3">
        <Input
          className="max-w-xs"
          value={draft.name}
          onChange={(e) => patch({ name: e.target.value })}
          autoFocus
        />
        <GroupPriceFields
          cost={draft.cost}
          margin={draft.margin}
          rounding={draft.rounding}
          price={draft.price}
          priceManual={priceManual}
          onCost={(cost) => patch({ cost })}
          onMargin={(margin) => patch({ margin })}
          onRounding={(rounding) => patch({ rounding })}
          onPrice={(price) => patch({ price }, { editPrice: true })}
          onResetPrice={() => {
            setPriceManual(false);
            setDraft((prev) => ({
              ...prev,
              price: quotedGroupPrice(prev.cost, prev.margin, prev.rounding),
            }));
          }}
        />
        <div className="flex gap-2">
          <Button
            size="sm"
            disabled={disabled || !draft.name.trim()}
            onClick={() => {
              onSave(draft);
              setEditing(false);
            }}
          >
            Guardar
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            onClick={() => {
              setDraft(initial);
              setEditing(false);
            }}
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <p className="text-sm">{group.name}</p>
        <p className="text-xs text-muted-foreground">
          Costo {formatMoney(group.cost, currency)} · Ganancia{" "}
          {storeToPct(group.marginPct)}% · Redondeo{" "}
          {formatMoney(group.rounding, currency)} · Precio{" "}
          {formatMoney(group.price, currency)}
        </p>
      </div>
      <Button
        size="icon-sm"
        variant="ghost"
        onClick={() => {
          setDraft(initial);
          setPriceManual(
            Math.abs(
              initial.price -
                quotedGroupPrice(initial.cost, initial.margin, initial.rounding),
            ) > 0.001,
          );
          setEditing(true);
        }}
        aria-label="Editar grupo"
      >
        <Pencil className="size-4" />
      </Button>
      <Button
        size="icon-sm"
        variant="ghost"
        disabled={disabled}
        onClick={onRemove}
        aria-label="Eliminar grupo"
      >
        <Trash2 className="size-4" />
      </Button>
    </div>
  );
}

type SupplierDraft = {
  name: string;
  phone: string;
  email: string;
  notes: string;
};

function SuppliersManager({
  clubSlug,
  suppliers,
}: {
  clubSlug: string;
  suppliers: Supplier[];
}) {
  const [draft, setDraft] = useState<SupplierDraft>({
    name: "",
    phone: "",
    email: "",
    notes: "",
  });
  const [isPending, startTransition] = useTransition();

  function add() {
    if (!draft.name.trim()) return;
    startTransition(async () => {
      const r = await createSupplierAction(clubSlug, draft);
      if (r.ok) setDraft({ name: "", phone: "", email: "", notes: "" });
      else toast.error("Error", { description: r.error });
    });
  }

  function save(id: string, next: SupplierDraft) {
    startTransition(async () => {
      const r = await updateSupplierAction(clubSlug, id, next);
      if (!r.ok) toast.error("Error", { description: r.error });
    });
  }

  function remove(id: string) {
    startTransition(async () => {
      const r = await deleteSupplierAction(clubSlug, id);
      if (!r.ok) toast.error("No se pudo eliminar", { description: r.error });
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Proveedores</CardTitle>
        <CardDescription>
          Cada producto puede tener un proveedor. Sirve para agrupar después
          los pedidos. No se puede eliminar un proveedor que está en uso.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-col gap-2">
          {suppliers.length === 0 && (
            <p className="text-sm text-muted-foreground">Sin proveedores.</p>
          )}
          {suppliers.map((s) => (
            <SupplierRow
              key={s.id}
              supplier={s}
              disabled={isPending}
              onSave={(next) => save(s.id, next)}
              onRemove={() => remove(s.id)}
            />
          ))}
        </div>
        <SupplierFields
          draft={draft}
          onChange={setDraft}
          onSubmit={add}
          submitLabel="Agregar"
          disabled={isPending}
        />
      </CardContent>
    </Card>
  );
}

function SupplierFields({
  draft,
  onChange,
  onSubmit,
  onCancel,
  submitLabel,
  disabled,
}: {
  draft: SupplierDraft;
  onChange: (draft: SupplierDraft) => void;
  onSubmit: () => void;
  onCancel?: () => void;
  submitLabel: string;
  disabled: boolean;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3">
      <div className="grid gap-2 sm:grid-cols-3">
        <Input
          placeholder="Nombre"
          aria-label="Nombre del proveedor"
          value={draft.name}
          onChange={(e) => onChange({ ...draft, name: e.target.value })}
        />
        <Input
          placeholder="Teléfono"
          aria-label="Teléfono del proveedor"
          value={draft.phone}
          onChange={(e) => onChange({ ...draft, phone: e.target.value })}
        />
        <Input
          type="email"
          placeholder="Email"
          aria-label="Email del proveedor"
          value={draft.email}
          onChange={(e) => onChange({ ...draft, email: e.target.value })}
        />
      </div>
      <Input
        placeholder="Nota"
        aria-label="Nota del proveedor"
        value={draft.notes}
        onChange={(e) => onChange({ ...draft, notes: e.target.value })}
      />
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onSubmit}
          disabled={disabled || !draft.name.trim()}
        >
          {submitLabel === "Agregar" && <Plus className="size-4" />}
          {submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" size="icon-sm" variant="ghost" onClick={onCancel}>
            <X className="size-4" />
          </Button>
        )}
      </div>
    </div>
  );
}

function SupplierRow({
  supplier,
  disabled,
  onSave,
  onRemove,
}: {
  supplier: Supplier;
  disabled: boolean;
  onSave: (draft: SupplierDraft) => void;
  onRemove: () => void;
}) {
  const initial: SupplierDraft = {
    name: supplier.name,
    phone: supplier.phone ?? "",
    email: supplier.email ?? "",
    notes: supplier.notes ?? "",
  };
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(initial);
  const detail = [supplier.phone, supplier.email, supplier.notes]
    .filter(Boolean)
    .join(" · ");

  if (editing) {
    return (
      <SupplierFields
        draft={draft}
        onChange={setDraft}
        onSubmit={() => {
          onSave(draft);
          setEditing(false);
        }}
        onCancel={() => {
          setDraft(initial);
          setEditing(false);
        }}
        submitLabel="Guardar"
        disabled={disabled}
      />
    );
  }

  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <p className="text-sm">{supplier.name}</p>
        {detail && (
          <p className="truncate text-xs text-muted-foreground">{detail}</p>
        )}
      </div>
      <Button
        size="icon-sm"
        variant="ghost"
        onClick={() => {
          setDraft(initial);
          setEditing(true);
        }}
        aria-label="Editar proveedor"
      >
        <Pencil className="size-4" />
      </Button>
      <Button
        size="icon-sm"
        variant="ghost"
        disabled={disabled}
        onClick={onRemove}
        aria-label="Eliminar proveedor"
      >
        <Trash2 className="size-4" />
      </Button>
    </div>
  );
}

function TypesManager({
  clubSlug,
  types,
}: {
  clubSlug: string;
  types: ProductType[];
}) {
  const [value, setValue] = useState("");
  const [isPending, startTransition] = useTransition();

  function add() {
    const name = value.trim();
    if (!name) return;
    startTransition(async () => {
      const r = await createProductTypeAction(clubSlug, { name });
      if (r.ok) setValue("");
      else toast.error("Error", { description: r.error });
    });
  }

  function rename(id: string, name: string) {
    startTransition(async () => {
      const r = await updateProductTypeAction(clubSlug, id, { name });
      if (!r.ok) toast.error("Error", { description: r.error });
    });
  }

  function remove(id: string) {
    startTransition(async () => {
      const r = await deleteProductTypeAction(clubSlug, id);
      if (!r.ok) toast.error("No se pudo eliminar", { description: r.error });
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tipos de producto</CardTitle>
        <CardDescription>
          Sirven para clasificar y filtrar el catálogo. No se pueden eliminar si
          están en uso.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-col gap-2">
          {types.length === 0 && (
            <p className="text-sm text-muted-foreground">Sin tipos.</p>
          )}
          {types.map((t) => (
            <TypeRow
              key={t.id}
              name={t.name}
              disabled={isPending}
              onRename={(name) => rename(t.id, name)}
              onRemove={() => remove(t.id)}
            />
          ))}
        </div>
        <div className="flex gap-2">
          <Input
            className="max-w-xs"
            placeholder="Nuevo tipo (ej. Bar, Insumos)"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={add}
            disabled={isPending}
          >
            <Plus className="size-4" /> Agregar
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function TypeRow({
  name,
  disabled,
  onRename,
  onRemove,
}: {
  name: string;
  disabled: boolean;
  onRename: (name: string) => void;
  onRemove: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);

  if (editing) {
    return (
      <div className="flex items-center gap-2">
        <Input
          className="max-w-xs"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoFocus
        />
        <Button
          size="sm"
          disabled={disabled}
          onClick={() => {
            if (value.trim() && value.trim() !== name) onRename(value.trim());
            setEditing(false);
          }}
        >
          Guardar
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          onClick={() => {
            setValue(name);
            setEditing(false);
          }}
        >
          <X className="size-4" />
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <span className="min-w-40 text-sm">{name}</span>
      <Button
        size="icon-sm"
        variant="ghost"
        onClick={() => setEditing(true)}
        aria-label="Renombrar"
      >
        <Pencil className="size-4" />
      </Button>
      <Button
        size="icon-sm"
        variant="ghost"
        disabled={disabled}
        onClick={onRemove}
        aria-label="Eliminar"
      >
        <Trash2 className="size-4" />
      </Button>
    </div>
  );
}
