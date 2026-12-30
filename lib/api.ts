import { supabase } from "@/lib/supabase/client";
import type { Profile, Location, Item, ItemWH, OrderItem, StockRow, Requisition, Dispatch, ReportRow, UserRow, Option, Vendor, Notification, Receiver, UsageRow, BranchInventory, WhLedgerRow, Benchmark, PurchaseRow, PurchaseOrder, CostingRow, CostingDetail, ReceiveBatch, BranchSpendRow, BranchSpendDetail, BranchConsumptionRow, ReqMessage, Batch, DtbCostRow, DtbCostDetail, BranchBenchmark, RiderMarketRow, RiderDtbRow, GrnRow, POReorderRow } from "@/lib/types";

async function rpc<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

// ---- Auth / profile --------------------------------------------------------
export async function fetchProfile(): Promise<Profile | null> {
  // Use the locally-stored session (no network round-trip to /auth/v1/user, which
  // can transiently fail and look like "no account"). Fall back to getUser only
  // if the session has no user id yet.
  let uid = (await supabase.auth.getSession()).data.session?.user?.id;
  if (!uid) uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) return null;
  const { data, error } = await supabase.from("profiles").select("*").eq("id", uid).maybeSingle();
  if (error) throw new Error(error.message);
  return data as Profile | null;
}
export const signIn = (email: string, password: string) =>
  supabase.auth.signInWithPassword({ email, password });
export const signOut = () => supabase.auth.signOut();

// ---- Reads -----------------------------------------------------------------
export async function fetchLocations(): Promise<Location[]> {
  const { data, error } = await supabase.from("locations").select("*").order("sort_order");
  if (error) throw new Error(error.message);
  return (data ?? []) as Location[];
}
export async function fetchItemsWH(): Promise<ItemWH[]> {
  const { data, error } = await supabase.from("v_item_wh").select("*").order("name");
  if (error) throw new Error(error.message);
  return (data ?? []) as ItemWH[];
}
export async function fetchItems(): Promise<Item[]> {
  const { data, error } = await supabase.from("items").select("*").eq("archived", false).order("name");
  if (error) throw new Error(error.message);
  return (data ?? []) as Item[];
}
// items a requester can order, with warehouse availability (out-of-stock flag)
export async function fetchOrderItems(): Promise<OrderItem[]> {
  return rpc<OrderItem[]>("orderable_items", {});
}
export async function fetchStock(location?: string): Promise<StockRow[]> {
  let q = supabase.from("v_stock").select("*").order("name");
  if (location) q = q.eq("location", location);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as StockRow[];
}
const REQ_SELECT =
  "*, requisition_lines(*, items(sku,name,packaging,pack_size,company,vendor,category,unit_price))";
export async function fetchRequisitions(): Promise<Requisition[]> {
  const { data, error } = await supabase.from("requisitions").select(REQ_SELECT)
    .order("created_at", { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []) as Requisition[];
}
const DISP_SELECT = "*, dispatch_lines(*, items(sku,name,packaging,unit_price))";
export async function fetchDispatches(): Promise<Dispatch[]> {
  const { data, error } = await supabase.from("dispatches").select(DISP_SELECT)
    .order("created_at", { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []) as Dispatch[];
}
export async function fetchReports(): Promise<ReportRow[]> {
  const { data, error } = await supabase.from("stock_reports").select("*, items(sku,name)")
    .order("ts", { ascending: false }).limit(500);
  if (error) throw new Error(error.message);
  return (data ?? []) as ReportRow[];
}

// ---- Writes (RPCs) ---------------------------------------------------------
export const itemUpsert = (p: Record<string, unknown>) => rpc<string>("item_upsert", { p });
export const itemDelete = (p_item: string) => rpc<string>("item_delete", { p_item });
export const itemsImport = (rows: Record<string, unknown>[]) => rpc<number>("items_import", { p: rows });
export const receive = (p_item: string, p_qty: number, p_unit_price: number | null, p_supplier: string | null) =>
  rpc<string>("receive", { p_item, p_qty, p_unit_price, p_supplier });
export const stockAdjust = (itemId: string, newQty: number, reason: string | null) =>
  rpc<void>("stock_adjust", { p_item: itemId, p_new_qty: newQty, p_reason: reason });

export type ReceiveLine = { item_id: string; qty: number; unit_price: number | null; mfg: string | null; exp: string | null };
export const receiveBatch = (vendor: string | null, billB64: string | null, billMime: string | null, fileName: string | null, location: string, lines: ReceiveLine[]) =>
  rpc<string>("receive_batch", { p_vendor: vendor, p_bill_b64: billB64, p_bill_mime: billMime, p_file_name: fileName, p_location: location, p_lines: lines });

// Turn an uploaded bill into base64 for the DB. Images are downscaled + compressed; other files kept as-is.
export async function fileToBill(file: File): Promise<{ b64: string; mime: string; name: string }> {
  const isImage = file.type.startsWith("image/");
  if (isImage) {
    try {
      const dataUrl = await new Promise<string>((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = rej; fr.readAsDataURL(file); });
      const img = await new Promise<HTMLImageElement>((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = dataUrl; });
      const max = 1600; let { width: w, height: h } = img;
      if (w > max || h > max) { const r = Math.min(max / w, max / h); w = Math.round(w * r); h = Math.round(h * r); }
      const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
      cv.getContext("2d")!.drawImage(img, 0, 0, w, h);
      const out = cv.toDataURL("image/jpeg", 0.7);
      return { b64: out.split(",")[1], mime: "image/jpeg", name: file.name.replace(/\.[^.]+$/, "") + ".jpg" };
    } catch { /* fall through to raw */ }
  }
  const b64 = await new Promise<string>((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(",")[1]); fr.onerror = rej; fr.readAsDataURL(file); });
  return { b64, mime: file.type || "application/octet-stream", name: file.name };
}
export async function billContent(id: string): Promise<{ content_b64: string | null; mime: string | null; file_name: string | null; drive_link: string | null } | null> {
  const { data, error } = await supabase.from("bills").select("content_b64,mime,file_name,drive_link").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data as { content_b64: string | null; mime: string | null; file_name: string | null; drive_link: string | null } | null;
}
export async function fetchReceiveBatches(): Promise<ReceiveBatch[]> {
  return rpc<ReceiveBatch[]>("receive_batches", { p_limit: 60 });
}
export const billDecide = (id: string, action: "approve" | "reject", reason: string | null = null) =>
  rpc<void>("bill_decide", { p_id: id, p_action: action, p_reason: reason });
// Attach an extra bill to an existing GRN (multi-bill receiving).
export const billAttach = (grn: string, b64: string, mime: string, fileName: string) =>
  rpc<string>("bill_attach", { p_grn: grn, p_b64: b64, p_mime: mime, p_file_name: fileName });
// ---- GRN receiving view (grouped goods-in) --------------------------------
export const fetchGrns = () => rpc<GrnRow[]>("grn_list", { p_limit: 200 });
export const grnLineEdit = (grn: string, item: string, qty: number, price: number) =>
  rpc<void>("grn_line_edit", { p_grn: grn, p_item: item, p_qty: qty, p_price: price });
export const grnMarkPaid = (grn: string, on: boolean) =>
  rpc<void>("grn_mark_paid", { p_grn: grn, p_on: on });
export const whAdjust = (p_item: string, p_delta: number, p_note: string | null) =>
  rpc<string>("wh_adjust", { p_item, p_delta, p_note });
export const issue = (p_item: string, p_qty: number, p_note: string | null) =>
  rpc<string>("issue", { p_item, p_qty, p_note });
// Admin issues goods straight out of the warehouse to a branch as a direct expense:
// deducts warehouse stock AND records the branch expense (no requisition needed).
export const whDirectIssue = (p_item: string, p_location: string, p_qty: number, p_note: string | null) =>
  rpc<string>("wh_direct_issue", { p_item, p_location, p_qty, p_note });
export const branchCount = (p_item: string, p_new_qty: number) =>
  rpc<string>("branch_count", { p_item, p_new_qty });
export const requisitionCreate = (lines: { item_id: string; qty: number }[], note: string | null, branch: string | null = null) =>
  rpc<string>("requisition_create", { p_lines: lines, p_note: note, p_branch: branch });
export const requisitionDecide = (p_req: string, p_action: "accept" | "reject", p_reason: string | null) =>
  rpc<void>("requisition_decide", { p_req, p_action, p_reason });
export const requisitionReady = (p_req: string) => rpc<void>("requisition_ready", { p_req });
export const requisitionPrepare = (p_req: string) => rpc<void>("requisition_prepare", { p_req });
export const requisitionAdminEdit = (p_req: string, lines: { item_id: string; qty: number }[], note: string | null) =>
  rpc<void>("requisition_admin_edit", { p_req, p_lines: lines, p_note: note });
// ---- Requisition messages (approver <-> requester chat) --------------------
export async function fetchReqMessages(reqId: string): Promise<ReqMessage[]> {
  const { data, error } = await supabase.from("requisition_messages").select("*").eq("requisition_id", reqId).order("created_at");
  if (error) throw new Error(error.message);
  return (data ?? []) as ReqMessage[];
}
export const reqMessagePost = (reqId: string, body: string) => rpc<string>("req_message_post", { p_req: reqId, p_body: body });
export const reqMessagesSeen = (reqId: string) => rpc<void>("req_messages_seen", { p_req: reqId });
export async function fetchReqUnread(): Promise<Record<string, number>> {
  const { data, error } = await supabase.rpc("req_unread");
  if (error) throw new Error(error.message);
  const m: Record<string, number> = {};
  ((data as { requisition_id: string; n: number }[] | null) ?? []).forEach((r) => { m[r.requisition_id] = Number(r.n); });
  return m;
}
// total messages per requisition (used for the admin's chat icon count)
export async function fetchReqMsgCounts(): Promise<Record<string, number>> {
  const { data, error } = await supabase.rpc("req_msg_counts");
  if (error) throw new Error(error.message);
  const m: Record<string, number> = {};
  ((data as { requisition_id: string; n: number }[] | null) ?? []).forEach((r) => { m[r.requisition_id] = Number(r.n); });
  return m;
}
export const requisitionCollect = (p_req: string, lines: { item_id: string; qty: number }[]) =>
  rpc<string>("requisition_collect", { p_req, p_lines: lines });
export const dispatchCreate = (p_branch: string, lines: { item_id: string; qty: number }[], note: string | null) =>
  rpc<string>("dispatch_create", { p_branch, p_lines: lines, p_note: note });
export const dispatchSend = (p_dispatch: string, note: string | null) =>
  rpc<string>("dispatch_send", { p_dispatch, p_note: note });
export const dispatchReceive = (p_dispatch: string) => rpc<void>("dispatch_receive", { p_dispatch });

// ---- FIFO batches (dated stock lots) ---------------------------------------
export async function fetchBatches(location = "WH"): Promise<Batch[]> {
  const { data, error } = await supabase.from("batches")
    .select("*, items(sku,name,company,packaging,pack_size)")
    .eq("location", location)
    .order("exp_date", { ascending: true, nullsFirst: false })
    .order("mfg_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Batch[];
}
export const batchAdd = (p: { item_id: string; mfg: string | null; exp: string | null; qty: number; location?: string; unit_price?: number | null; note?: string | null }) =>
  rpc<string>("batch_add", { p_item: p.item_id, p_mfg: p.mfg, p_exp: p.exp, p_qty: p.qty, p_location: p.location ?? "WH", p_unit_price: p.unit_price ?? null, p_note: p.note ?? null });
export const batchDelete = (id: string) => rpc<void>("batch_delete", { p_id: id });

// ---- Housekeeping (Kamran) · add items with photo --------------------------
export const housekeepingItemAdd = (p: Record<string, unknown>) => rpc<string>("housekeeping_item_add", { p });
export async function fetchItemImage(id: string): Promise<{ image_b64: string | null; image_mime: string | null } | null> {
  const { data, error } = await supabase.from("items").select("image_b64,image_mime").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data as { image_b64: string | null; image_mime: string | null } | null;
}

// ---- FnB · direct-to-branch (DTB) items, receiving, costing ----------------
export const dtbItemAdd = (p: Record<string, unknown>) => rpc<string>("dtb_item_add", { p });
export const dtbReceive = (vendor: string | null, billB64: string | null, billMime: string | null, fileName: string | null, branch: string, lines: ReceiveLine[]) =>
  rpc<string>("dtb_receive", { p_vendor: vendor, p_bill_b64: billB64, p_bill_mime: billMime, p_file_name: fileName, p_branch: branch, p_lines: lines });
export async function fetchDtbCosting(from: string | null, to: string | null): Promise<DtbCostRow[]> {
  return rpc<DtbCostRow[]>("dtb_costing", { p_from: from, p_to: to });
}
export async function fetchDtbCostingDetail(itemId: string, from: string | null, to: string | null): Promise<DtbCostDetail[]> {
  return rpc<DtbCostDetail[]>("dtb_costing_detail", { p_item: itemId, p_from: from, p_to: to });
}

// ---- Users (admin) ---------------------------------------------------------
export async function fetchUsers(): Promise<UserRow[]> {
  const { data, error } = await supabase.from("v_users").select("*").order("role").order("branch");
  if (error) throw new Error(error.message);
  return (data ?? []) as UserRow[];
}
export const userCreate = (p: Record<string, unknown>) => rpc<string>("user_create", { p });
export const userUpdate = (p_id: string, p: Record<string, unknown>) => rpc<void>("user_update", { p_id, p });
export const userSetPassword = (p_id: string, p_password: string) => rpc<void>("user_set_password", { p_id, p_password });

// ---- Options (categories / packaging) --------------------------------------
export async function fetchOptions(): Promise<Option[]> {
  const { data, error } = await supabase.from("options").select("*").order("kind").order("value");
  if (error) throw new Error(error.message);
  return (data ?? []) as Option[];
}
export const optionAdd = (kind: "category" | "packaging", value: string) =>
  rpc<string>("option_add", { p_kind: kind, p_value: value });
export const optionUpdate = (id: string, value: string) => rpc<void>("option_update", { p_id: id, p_value: value });
export const optionDelete = (id: string) => rpc<void>("option_delete", { p_id: id });

// ---- Vendors (admin) -------------------------------------------------------
export async function fetchVendors(): Promise<Vendor[]> {
  const { data, error } = await supabase.from("vendors").select("*").order("name");
  if (error) throw new Error(error.message);
  return (data ?? []) as Vendor[];
}
export const vendorUpsert = (p: Record<string, unknown>) => rpc<string>("vendor_upsert", { p });
export const vendorDelete = (id: string) => rpc<void>("vendor_delete", { p_id: id });

// ---- Notifications (approver) ----------------------------------------------
export async function fetchNotifications(): Promise<Notification[]> {
  const { data, error } = await supabase.from("notifications").select("*")
    .order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []) as Notification[];
}
export const notificationsMarkSeen = () => rpc<void>("notifications_mark_seen", {});
export const notifyTest = (target: string) => rpc<number>("notify_test", { p_target: target });

// ---- Web Push --------------------------------------------------------------
export const pushSubscribe = (p: { endpoint: string; p256dh: string; auth: string; ua?: string | null }) =>
  rpc<void>("push_subscribe", { p_endpoint: p.endpoint, p_p256dh: p.p256dh, p_auth: p.auth, p_ua: p.ua ?? null });
export const pushUnsubscribe = (endpoint: string) => rpc<void>("push_unsubscribe", { p_endpoint: endpoint });

// ---- Receivers (per-branch names + checkout) -------------------------------
export async function fetchReceivers(branch?: string): Promise<Receiver[]> {
  let q = supabase.from("receivers").select("*").order("name");
  if (branch) q = q.eq("branch", branch);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as Receiver[];
}
export const receiverAdd = (branch: string, name: string) => rpc<string>("receiver_add", { p_branch: branch, p_name: name });
export const receiverDelete = (id: string) => rpc<void>("receiver_delete", { p_id: id });
export const receiverCheckout = (req: string, receiver: string, lines: { item_id: string; qty: number }[], remarks: string | null = null) =>
  rpc<string>("receiver_checkout", { p_req: req, p_receiver: receiver, p_lines: lines, p_remarks: remarks });

// ---- Branch usage report ---------------------------------------------------
export async function fetchDispatchUsage(): Promise<UsageRow[]> {
  const { data, error } = await supabase.from("v_dispatch_usage").select("*")
    .order("ts", { ascending: false }).limit(5000);
  if (error) throw new Error(error.message);
  return (data ?? []) as UsageRow[];
}

// ---- Scheduling config + daily branch inventory ----------------------------
export async function fetchConfig(): Promise<Record<string, string>> {
  const { data, error } = await supabase.from("config").select("*");
  if (error) throw new Error(error.message);
  const m: Record<string, string> = {};
  (data ?? []).forEach((r) => { const row = r as { key: string; value: string }; m[row.key] = row.value; });
  return m;
}
export const configSet = (key: string, value: string) => rpc<void>("config_set", { p_key: key, p_value: value });
// Warehouse open/close — visible to all roles, toggled by admin.
export async function fetchWarehouseOpen(): Promise<boolean> {
  const { data, error } = await supabase.from("config").select("value").eq("key", "warehouse_open").maybeSingle();
  if (error) throw new Error(error.message);
  return ((data as { value: string } | null)?.value ?? "true") !== "false";
}
export const warehouseSetOpen = (open: boolean) => rpc<void>("config_set", { p_key: "warehouse_open", p_value: open ? "true" : "false" });
export const branchInventorySubmit = (lines: { item_id: string; qty: number }[], note: string | null = null) =>
  rpc<string>("branch_inventory_submit", { p_lines: lines, p_note: note });
export async function fetchWhLedger(from: string, to: string): Promise<WhLedgerRow[]> {
  const { data, error } = await supabase.rpc("wh_ledger", { p_from: from, p_to: to });
  if (error) throw new Error(error.message);
  return (data ?? []) as WhLedgerRow[];
}
export const whClosingSave = (date: string, lines: { item_id: string; qty: number }[]) =>
  rpc<void>("wh_closing_save", { p_date: date, p_lines: lines });

// ---- Benchmarks + purchase order -------------------------------------------
export async function fetchBenchmarks(): Promise<Benchmark[]> {
  const { data, error } = await supabase.from("benchmarks").select("*");
  if (error) throw new Error(error.message);
  return (data ?? []) as Benchmark[];
}
export const benchmarkSave = (lines: { item_id: string; monthly_qty: number; reorder_at: number | null }[]) =>
  rpc<void>("benchmark_save", { p_lines: lines });
// Per-branch standard requirement matrix (how much each branch needs per item).
export const fetchBranchBenchmarks = () => rpc<BranchBenchmark[]>("branch_benchmark_list", {});
export const branchBenchmarkSave = (lines: { item_id: string; branch: string; qty: number }[]) =>
  rpc<void>("branch_benchmark_save", { p_lines: lines });
// Rider: items that hit benchmark (with a market set) + DTB requests + target marking.
export const fetchRiderMarket = () => rpc<RiderMarketRow[]>("rider_market", {});
export const fetchRiderDtb = () => rpc<RiderDtbRow[]>("rider_dtb", {});
export const riderTargetSet = (itemId: string, on: boolean) => rpc<void>("rider_target_set", { p_item: itemId, p_on: on });
export const riderMarkBought = (itemId: string, on: boolean) => rpc<void>("rider_mark_bought", { p_item: itemId, p_on: on });
export async function fetchPurchaseOrder(): Promise<PurchaseRow[]> {
  const { data, error } = await supabase.from("v_purchase_order").select("*").order("name");
  if (error) throw new Error(error.message);
  return (data ?? []) as PurchaseRow[];
}
// Reorder rows with vendor/company/market (for grouped per-vendor PO printing).
export const fetchPurchaseRows = () => rpc<POReorderRow[]>("purchase_order_rows", {});
export const poCreate = (p: { vendor: string | null; note: string | null; lines: { item_id: string; qty: number; unit_price: number }[] }) =>
  rpc<string>("po_create", { p });
export const poDelete = (p_id: string) => rpc<void>("po_delete", { p_id });
// ---- Costing (per-item purchase history) -----------------------------------
export async function fetchCosting(from: string | null, to: string | null): Promise<CostingRow[]> {
  return rpc<CostingRow[]>("costing_summary", { p_from: from, p_to: to });
}
export async function fetchCostingDetail(itemId: string, from: string | null, to: string | null): Promise<CostingDetail[]> {
  return rpc<CostingDetail[]>("costing_detail", { p_item: itemId, p_from: from, p_to: to });
}
export const receiptDelete = (ref: string) => rpc<void>("receipt_delete", { p_ref: ref });
export async function fetchBranchSpend(branch: string, from: string | null, to: string | null): Promise<BranchSpendRow[]> {
  return rpc<BranchSpendRow[]>("branch_spend_summary", { p_branch: branch, p_from: from, p_to: to });
}
export async function fetchBranchSpendDetail(branch: string, itemId: string, from: string | null, to: string | null): Promise<BranchSpendDetail[]> {
  return rpc<BranchSpendDetail[]>("branch_spend_detail", { p_branch: branch, p_item: itemId, p_from: from, p_to: to });
}
export async function fetchBranchConsumption(from: string | null, to: string | null): Promise<BranchConsumptionRow[]> {
  return rpc<BranchConsumptionRow[]>("branch_consumption", { p_from: from, p_to: to });
}

export async function fetchPurchaseOrders(): Promise<PurchaseOrder[]> {
  const { data, error } = await supabase.from("purchase_orders")
    .select("*, purchase_order_lines(*, items(sku,name))")
    .order("created_at", { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []) as PurchaseOrder[];
}

export async function fetchBranchInventory(): Promise<BranchInventory[]> {
  const { data, error } = await supabase.from("branch_inventory")
    .select("*, branch_inventory_lines(qty, items(sku,name))")
    .order("for_date", { ascending: false }).order("branch").limit(300);
  if (error) throw new Error(error.message);
  return (data ?? []) as BranchInventory[];
}
