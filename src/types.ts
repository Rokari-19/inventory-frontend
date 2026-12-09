export type Role = "OWNER" | "ADMIN" | "MANAGER" | "STOREKEEPER" | "SALES" | "AUDITOR";

export interface Location {
  id: number;
  name: string;
  code: string;
  address: string;
  is_active: boolean;
}

export interface OrganizationMembership {
  organization_id: number;
  organization_name: string;
  organization_slug: string;
  role: Role;
  locations: Location[];
}

export interface Category {
  id: number;
  name: string;
  is_active: boolean;
}

export interface UnitOfMeasure {
  id: number;
  name: string;
  symbol: string;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  description: string;
  category: number;
  category_name: string;
  unit: number;
  unit_name: string;
  unit_symbol: string;
  reorder_level: string;
  is_active: boolean;
  created_at: string;
}

export interface Supplier {
  id: number;
  name: string;
  email: string;
  phone: string;
  address: string;
  is_active: boolean;
}

export interface StockBalance {
  id: number;
  product: number;
  product_name: string;
  sku: string;
  unit_symbol: string;
  reorder_level: string;
  location: number;
  location_name: string;
  quantity: string;
  is_low_stock: boolean;
  updated_at: string;
}

export interface StockMovement {
  id: number;
  product: number;
  product_name: string;
  sku: string;
  location: number;
  location_name: string;
  movement_type: string;
  quantity_delta: string;
  balance_after: string;
  reference: string;
  reason: string;
  created_by: number;
  actor_name: string;
  created_at: string;
}

export interface PurchaseOrderLine {
  id: number;
  product: number;
  product_name: string;
  sku: string;
  unit_symbol: string;
  ordered_quantity: string;
  received_quantity: string;
  outstanding_quantity: string;
  unit_cost: string;
}

export interface PurchaseOrder {
  id: number;
  supplier: number;
  supplier_name: string;
  destination: number;
  destination_name: string;
  reference: string;
  status: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  lines: PurchaseOrderLine[];
}

export interface TransferLine {
  id: number;
  product: number;
  product_name: string;
  sku: string;
  quantity: string;
  received_quantity: string | null;
  in_transit_quantity: string;
  discrepancy_quantity: string;
  discrepancy_reason: string;
}

export interface StockTransfer {
  id: number;
  reference: string;
  source: number;
  source_name: string;
  destination: number;
  destination_name: string;
  status: string;
  requested_by_name: string;
  approved_by: number | null;
  dispatched_at: string | null;
  received_at: string | null;
  created_at: string;
  lines: TransferLine[];
}

export interface StockAdjustmentLine {
  id: number;
  product: number;
  product_name: string;
  sku: string;
  quantity_delta: string;
}

export interface StockAdjustment {
  id: number;
  location: number;
  location_name: string;
  reference: string;
  reason: string;
  status: string;
  created_by_name: string;
  reviewed_by_name: string;
  created_at: string;
  lines: StockAdjustmentLine[];
}

export interface SaleLine {
  id: number;
  product: number;
  product_name: string;
  sku: string;
  unit_symbol: string;
  quantity: string;
  unit_price: string;
}

export interface Sale {
  id: number;
  location: number;
  location_name: string;
  reference: string;
  status: string;
  created_by_name: string;
  created_at: string;
  completed_at: string | null;
  lines: SaleLine[];
  total: string | number;
}


export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface PurchaseReceipt {
  id: number;
  purchase_order: number;
  idempotency_key: string;
  received_by: number;
  received_at: string;
  lines: Array<{ id: number; purchase_order_line: number; product: number; product_name: string; quantity: string; unit_cost: string }>;
}

export interface OpeningStockImport {
  id: number;
  location: number;
  reference: string;
  idempotency_key: string;
  imported_by: number;
  created_at: string;
  lines: Array<{ product: number; sku: string; name: string; quantity: string }>;
}

export interface InventoryData {
  locations: Location[];
  products: Product[];
  categories: Category[];
  units: UnitOfMeasure[];
  suppliers: Supplier[];
  stock: StockBalance[];
  movements: StockMovement[];
  purchaseOrders: PurchaseOrder[];
  transfers: StockTransfer[];
  adjustments: StockAdjustment[];
  sales: Sale[];
  purchaseReceipts: PurchaseReceipt[];
  openingStockImports: OpeningStockImport[];
  purchaseReceipts: PurchaseReceipt[];
  openingStockImports: OpeningStockImport[];
}
