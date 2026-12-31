export type Role = "admin" | "branch" | "fnb" | "approver" | "receiver" | "accounts" | "dispatcher" | "housekeeping" | "rider" | "payments";

// supply.grn_list() — one received GRN with its items, bills and paid status
export interface GrnLine {
  item_id: string;
  name: string;
  sku: string;
  qty: number;
  unit_price: number;
  total: number;
  mfg: string | null;
  exp: string | null;
  location: string | null;
}
export interface GrnBill {
  id: string;
  file_name: string | null;
  status: string;
  reject_reason: string | null;
}
export interface GrnRow {
  grn: string;
  vendor: string | null;
  location: string | null;
  received_by: string | null;
  created_at: string;
  total: number;
  paid: boolean;
  paid_by: string | null;
  paid_at: string | null;
  items: GrnLine[];
  bills: GrnBill[];
}

export interface Notification {
  id: string;
  for_role: string;
  kind: string;
  title: string;
  body: string | null;
  ref: string | null;
  branch: string | null;
  requisition_id: string | null;
  seen: boolean;
  created_at: string;
}

export interface Option {
  id: string;
  kind: "category" | "packaging";
  value: string;
}

export interface Vendor {
  id: string;
  name: string;
  contact: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  created_at: string;
}

export interface Receiver {
  id: string;
  branch: string;
  name: string;
}

export interface BranchInventory {
  id: string;
  branch: string;
  for_date: string;
  submitted_by: string | null;
  note: string | null;
  submitted_at: string;
  branch_inventory_lines: { qty: number; items: { sku: string; name: string } | null }[];
}

export interface Benchmark {
  item_id: string;
  monthly_qty: number;
  reorder_at: number | null;
}

export interface PurchaseRow {
  item_id: string;
  sku: string;
  name: string;
  category: string | null;
  packaging: string | null;
  unit_price: number;
  in_wh: number;
  monthly_qty: number;
  reorder_at: number;
  suggested_order: number;
}

// supply.purchase_order_rows() — reorder suggestions with vendor/company/market
export interface POReorderRow {
  item_id: string;
  sku: string;
  name: string;
  company: string | null;
  vendor: string | null;
  market: string | null;
  category: string | null;
  packaging: string | null;
  unit_price: number;
  in_wh: number;
  monthly_qty: number;
  reorder_at: number;
  suggested_order: number;
}

export interface POLine {
  id: string;
  po_id: string;
  item_id: string;
  qty: number;
  unit_price: number;
  amount: number;
  items?: { sku: string; name: string } | null;
}
export interface PurchaseOrder {
  id: string;
  po_no: string;
  vendor: string | null;
  status: string;
  note: string | null;
  created_by: string | null;
  created_at: string;
  total: number;
  purchase_order_lines: POLine[];
}

export interface WhLedgerRow {
  item_id: string;
  name: string;
  sku: string;
  category: string | null;
  packaging: string | null;
  opening: number;
  received: number;
  sent: number;
  closing_sys: number;
  closing_entered: number | null;
  usage: number;
}

export interface UsageRow {
  dispatch_id: string;
  dn: string | null;
  ref: string;
  branch: string;
  status: string;
  received_by: string | null;
  ts: string;
  item_id: string;
  item_name: string;
  sku: string;
  category: string | null;
  packaging: string | null;
  qty: number;
  unit_price: number;
  value: number;
}

export interface Profile {
  id: string;
  full_name: string | null;
  role: Role;
  branch: string | null;
  email: string | null;
}

export interface UserRow {
  id: string;
  email: string | null;
  full_name: string | null;
  role: Role;
  branch: string | null;
  created_at: string;
}

export interface Location {
  code: string;
  name: string;
  is_warehouse: boolean;
  sort_order: number;
}

export interface Item {
  id: string;
  sku: string;
  name: string;
  company: string | null;
  vendor: string | null;
  market: string | null;
  category: string | null;
  packaging: string | null;
  pack_size: string | null;
  unit_price: number;
  branch_reorder: number;
  wh_buffer: number;
  is_dtb: boolean;
  is_housekeeping: boolean;
  created_at: string;
}

// supply.v_item_wh — every item with its warehouse qty (admin master)
export interface ItemWH extends Item {
  wh_qty: number;
  wh_value: number;
  low: boolean;
  has_image: boolean;
}

// supply.orderable_items() — items a requester can order, with warehouse availability
export interface OrderItem extends Item {
  wh_qty: number;
  available: boolean;
}

// supply.v_stock — on-hand per item+location with value + low flag
export interface StockRow {
  item_id: string;
  location: string;
  qty: number;
  sku: string;
  name: string;
  company: string | null;
  vendor: string | null;
  category: string | null;
  packaging: string | null;
  pack_size: string | null;
  unit_price: number;
  value: number;
  branch_reorder: number;
  wh_buffer: number;
  reorder_point: number;
  low: boolean;
}

export type ReqStatus = "Pending" | "Accepted" | "Prepared" | "Ready" | "Collected" | "Rejected";

// supply.batches — a dated stock lot (FIFO / FEFO)
export interface Batch {
  id: string;
  item_id: string;
  location: string;
  mfg_date: string | null;
  exp_date: string | null;
  qty_in: number;
  qty_remaining: number;
  ref: string | null;
  note: string | null;
  created_by: string | null;
  created_at: string;
  items?: { sku: string; name: string; company: string | null; packaging: string | null; pack_size: string | null } | null;
}

// one consumed lot recorded on a dispatch line
export interface BatchAlloc { mfg: string | null; exp: string | null; qty: number }

export interface ReqLine {
  id: string;
  requisition_id: string;
  item_id: string;
  qty: number;
  collected: number;
  items: { sku: string; name: string; packaging: string | null; pack_size: string | null; company: string | null; vendor: string | null; category: string | null; unit_price: number } | null;
}

export interface ReqMessage {
  id: string;
  requisition_id: string;
  from_user: string | null;
  from_role: string;
  body: string;
  created_at: string;
}

export interface Requisition {
  id: string;
  ref: string;
  branch: string;
  raised_by: string | null;
  note: string | null;
  status: ReqStatus;
  reject_reason: string | null;
  created_at: string;
  decided_at: string | null;
  decided_by: string | null;
  prepared_at: string | null;
  prepared_by: string | null;
  ready_at: string | null;
  ready_by: string | null;
  collected_at: string | null;
  requisition_lines: ReqLine[];
}

export type DispatchStatus = "Requested" | "In transit" | "Received";

export interface DispatchLine {
  id: string;
  dispatch_id: string;
  item_id: string;
  qty: number;
  batch_alloc: BatchAlloc[] | null;
  items: { sku: string; name: string; packaging: string | null; unit_price: number } | null;
}

export interface Dispatch {
  id: string;
  ref: string;
  dn: string | null;
  to_branch: string;
  note: string | null;
  status: DispatchStatus;
  received_by: string | null;
  remarks: string | null;
  requisition_id: string | null;
  created_at: string;
  dispatched_at: string | null;
  received_at: string | null;
  dispatch_lines: DispatchLine[];
}

export interface ReportRow {
  id: string;
  ts: string;
  type: string; // Receipt | Price update
  item_id: string;
  qty: number | null;
  unit_price: number | null;
  total: number | null;
  prev_price: number | null;
  ref: string | null;
  supplier: string | null;
  by_user: string | null;
  mfg_date?: string | null;
  exp_date?: string | null;
  vendor?: string | null;
  bill_path?: string | null;
  location?: string | null;
  items: { sku: string; name: string } | null;
}

export interface CostingRow {
  item_id: string;
  sku: string;
  name: string;
  category: string | null;
  times: number;
  total_qty: number;
  total_spent: number;
  avg_price: number | null;
  last_price: number | null;
  last_purchase: string | null;
}
export interface CostingDetail {
  ts: string;
  qty: number | null;
  unit_price: number | null;
  total: number | null;
  supplier: string | null;
  ref: string | null;
  by_user: string | null;
}

export interface BranchSpendRow {
  item_id: string;
  sku: string;
  name: string;
  category: string | null;
  company: string | null;
  vendor: string | null;
  times: number;
  total_qty: number;
  total_spent: number;
  last_ts: string | null;
}
export interface BranchSpendDetail {
  ts: string;
  source: string;
  ref: string | null;
  qty: number | null;
  unit_cost: number | null;
  value: number | null;
}

export interface BranchConsumptionRow {
  branch: string;
  branch_name: string;
  items: number;
  total_qty: number;
  total_spent: number;
  last_ts: string | null;
}

export interface DtbCostRow {
  item_id: string;
  sku: string;
  name: string;
  company: string | null;
  times: number;
  total_qty: number;
  total_spent: number;
  last_ts: string | null;
}
export interface DtbCostDetail {
  ts: string;
  branch: string | null;
  qty: number | null;
  unit_price: number | null;
  total: number | null;
  supplier: string | null;
  ref: string | null;
}

export interface ReceiveBatchItem {
  name: string;
  sku: string;
  qty: number | null;
  unit_price: number | null;
  total: number | null;
  mfg: string | null;
  exp: string | null;
}
export interface ReceiveBatch {
  grn: string;
  vendor: string | null;
  location: string | null;
  received_by: string | null;
  created_at: string;
  bill_id: string | null;
  bill_file: string | null;
  bill_status: string | null;
  bill_reason: string | null;
  total: number;
  items: ReceiveBatchItem[];
}

export interface BranchBenchmark {
  item_id: string;
  branch: string;
  qty: number;
}

export interface RiderMarketRow {
  item_id: string;
  sku: string;
  name: string;
  company: string | null;
  market: string;
  packaging: string | null;
  pack_size: string | null;
  in_wh: number;
  monthly_qty: number;
  unit_price: number;
  buy_qty: number;
  amount: number;
  targeted: boolean;
  bought: boolean;
}
export interface RiderDtbRow {
  item_id: string;
  sku: string;
  name: string;
  company: string | null;
  market: string | null;
  unit_price: number;
  branch: string;
  qty: number;
  ref: string;
  raised_by: string | null;
  status: string;
  created_at: string;
}
