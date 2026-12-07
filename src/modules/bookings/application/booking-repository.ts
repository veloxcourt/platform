import type {
  Booking,
  BookingSettings,
  WritableBookingSettings,
  ClubInfo,
  Court,
  CreateBookingData,
  CreateFixedBookingInput,
  FixedBookingTemplate,
  PaymentStatus,
  ReleasedFixedSlot,
  PlayerListItem,
  PlayerRef,
  UpdateBookingData,
  UpdateFixedBookingData,
} from "../domain/types";
import type { CourtInput } from "../domain/settings-schema";
import type { NewPlayerValues } from "../domain/new-player-schema";
import type {
  AddMovementData,
  PlayerAccount,
} from "@/modules/accounts/domain/types";
import type {
  PriceGroup,
  ProductListItem,
  ProductType,
  SellableProduct,
  Supplier,
} from "@/modules/catalog/domain/types";
import type {
  PriceGroupValues,
  ProductValues,
  SupplierValues,
} from "@/modules/catalog/domain/product-schema";

export type MutationResult = { ok: boolean; error?: string };

/// Contrato de acceso a datos del módulo de Turnos.
/// La capa de aplicación depende de esta interfaz, no de una implementación
/// concreta (Prisma, mock, etc.). Todas las operaciones están acotadas por club.
export interface BookingRepository {
  // Lectura
  getClubBySlug(slug: string): Promise<ClubInfo | null>;
  /// Devuelve todas las canchas del club (activas e inactivas).
  getCourts(clubId: string): Promise<Court[]>;
  getSettings(clubId: string): Promise<BookingSettings>;
  getClubCategories(clubId: string): Promise<string[]>;
  saveCategories(clubId: string, categories: string[]): Promise<string[]>;
  getPlayers(clubId: string): Promise<PlayerRef[]>;
  listPlayers(clubId: string): Promise<PlayerListItem[]>;
  getPlayerProfile(
    clubId: string,
    userId: string,
  ): Promise<NewPlayerValues | null>;
  createPlayer(clubId: string, input: NewPlayerValues): Promise<PlayerRef>;
  updatePlayer(
    clubId: string,
    userId: string,
    input: NewPlayerValues,
  ): Promise<void>;
  deletePlayer(clubId: string, userId: string): Promise<MutationResult>;
  setPlayerPhoto(
    clubId: string,
    userId: string,
    url: string | null,
  ): Promise<void>;
  getBookingsForDate(clubId: string, date: string): Promise<Booking[]>;
  getBookingsForRange(
    clubId: string,
    startDate: string,
    endDate: string,
  ): Promise<Booking[]>;

  // Escritura (configuración)
  updateSettings(
    clubId: string,
    settings: WritableBookingSettings,
  ): Promise<BookingSettings>;
  /// Reemplaza el conjunto de canchas del club a partir de la configuración.
  saveCourts(clubId: string, courts: CourtInput[]): Promise<Court[]>;

  // Escritura (reservas)
  createBooking(clubId: string, data: CreateBookingData): Promise<Booking>;
  updateBooking(
    clubId: string,
    bookingId: string,
    data: UpdateBookingData,
  ): Promise<void>;
  confirmBooking(clubId: string, bookingId: string): Promise<void>;
  cancelBooking(clubId: string, bookingId: string): Promise<void>;
  setBookingStatus(
    clubId: string,
    bookingId: string,
    status: "PRE_RESERVA" | "RESERVADO",
  ): Promise<void>;
  setBookingPayment(
    clubId: string,
    bookingId: string,
    status: PaymentStatus,
  ): Promise<void>;

  // Turnos fijos (plantillas recurrentes)
  getActiveFixedBookings(
    clubId: string,
    range?: { start: string; end: string },
  ): Promise<FixedBookingTemplate[]>;
  createFixedBooking(
    clubId: string,
    input: CreateFixedBookingInput,
  ): Promise<string>;
  updateFixedBooking(
    clubId: string,
    fixedBookingId: string,
    data: UpdateFixedBookingData,
  ): Promise<MutationResult>;
  cancelFixedBooking(clubId: string, fixedBookingId: string): Promise<void>;
  /// Fechas liberadas de turnos fijos activos entre startDate y endDate (inclusive).
  getReleasedFixedSlots(
    clubId: string,
    startDate: string,
    endDate: string,
  ): Promise<ReleasedFixedSlot[]>;
  /// Libera una fecha del turno fijo. La serie sigue.
  releaseFixedOccurrence(
    clubId: string,
    fixedBookingId: string,
    date: string,
  ): Promise<MutationResult>;
  /// Vuelve a ocupar esa fecha, si nadie más reservó el horario.
  restoreFixedOccurrence(
    clubId: string,
    fixedBookingId: string,
    date: string,
  ): Promise<MutationResult>;

  // Cuenta corriente del jugador
  getPlayerAccount(clubId: string, userId: string): Promise<PlayerAccount>;
  addAccountMovement(
    clubId: string,
    userId: string,
    data: AddMovementData,
  ): Promise<void>;

  // Catálogo: tipos de producto
  listProductTypes(clubId: string): Promise<ProductType[]>;
  createProductType(clubId: string, name: string): Promise<void>;
  updateProductType(clubId: string, id: string, name: string): Promise<void>;
  deleteProductType(clubId: string, id: string): Promise<MutationResult>;

  // Catálogo: grupos de precio
  listPriceGroups(clubId: string): Promise<PriceGroup[]>;
  createPriceGroup(
    clubId: string,
    input: PriceGroupValues,
  ): Promise<MutationResult>;
  updatePriceGroup(
    clubId: string,
    id: string,
    input: PriceGroupValues,
  ): Promise<MutationResult>;
  deletePriceGroup(clubId: string, id: string): Promise<MutationResult>;

  // Catálogo: proveedores
  listSuppliers(clubId: string): Promise<Supplier[]>;
  createSupplier(clubId: string, input: SupplierValues): Promise<MutationResult>;
  updateSupplier(
    clubId: string,
    id: string,
    input: SupplierValues,
  ): Promise<MutationResult>;
  deleteSupplier(clubId: string, id: string): Promise<MutationResult>;

  // Catálogo: productos
  listProducts(clubId: string): Promise<ProductListItem[]>;
  getProduct(
    clubId: string,
    id: string,
  ): Promise<(ProductValues & { photoUrl: string | null }) | null>;
  getSellableProducts(clubId: string): Promise<SellableProduct[]>;
  createProduct(
    clubId: string,
    input: ProductValues,
  ): Promise<MutationResult & { id?: string }>;
  updateProduct(
    clubId: string,
    id: string,
    input: ProductValues,
  ): Promise<MutationResult>;
  setProductActive(
    clubId: string,
    id: string,
    active: boolean,
  ): Promise<void>;
  setProductShowInPriceMenu(
    clubId: string,
    id: string,
    showInPriceMenu: boolean,
  ): Promise<void>;
  setProductShowInClientMenu(
    clubId: string,
    id: string,
    showInClientMenu: boolean,
  ): Promise<void>;
  reorderProducts(clubId: string, orderedIds: string[]): Promise<void>;
  setProductPhoto(
    clubId: string,
    id: string,
    url: string | null,
  ): Promise<void>;

  // Venta: cargar un producto a la cuenta del jugador (COMPRA con snapshot)
  sellProduct(
    clubId: string,
    userId: string,
    productId: string,
    quantity: number,
  ): Promise<MutationResult>;
}
