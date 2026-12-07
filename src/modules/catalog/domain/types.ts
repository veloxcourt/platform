// Dominio del Catálogo de productos.
// Montos en centavos (×100). marginPct en % ×100 (35,50% -> 3550).

export interface ProductType {
  id: string;
  name: string;
  active: boolean;
}

/// Costo, ganancia, redondeo y precio compartidos. Montos en centavos.
/// marginPct en % ×100.
export interface PriceGroup {
  id: string;
  name: string;
  cost: number;
  marginPct: number;
  rounding: number;
  price: number;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
}

export interface ProductComponentLine {
  componentId: string;
  quantity: number;
  /** Nombre del componente (solo lectura / UI). */
  componentName?: string;
  /** Unidad del componente (solo lectura / UI). */
  componentUnit?: string;
  /** Cantidad base del componente (solo lectura / UI). */
  componentBaseQuantity?: number;
  /** Costo del componente en centavos (solo lectura / UI). */
  componentCost?: number;
}

export interface ProductListItem {
  id: string;
  name: string;
  code: string | null;
  typeId: string | null;
  typeName: string | null;
  priceGroupId: string | null;
  priceGroupName: string | null;
  supplierId: string | null;
  supplierName: string | null;
  cost: number;
  marginPct: number;
  price: number;
  rounding: number;
  stock: number;
  isComposite: boolean;
  baseQuantity: number;
  unit: string;
  photoUrl: string | null;
  active: boolean;
  sortOrder: number;
  showInPriceMenu: boolean;
  showInClientMenu: boolean;
}

/// Producto vendible para el selector de venta.
export interface SellableProduct {
  id: string;
  name: string;
  price: number; // centavos
}
