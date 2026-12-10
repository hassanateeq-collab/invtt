-- ============================================================================
-- Hamsun — Supply & Inventory MVP — 0001 schema
-- Hub-and-spoke: one Main Warehouse (WH) supplies branches. Branches maintain
-- their own on-hand and PULL stock via requisitions; admin runs the warehouse.
-- Stock on hand is kept in sync by a trigger off the stock_movements ledger.
-- Writes happen through Edge Functions (service role); RLS below scopes READS
-- and blocks stray client writes.
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Locations (fixed): one warehouse + branches
-- ---------------------------------------------------------------------------
create table if not exists locations (
  code         text primary key,                 -- 'WH','FSL','EXT','NEST','DHA','CLF','CORTI'
  name         text not null,
  is_warehouse boolean not null default false,
  sort_order   int not null default 0
);

insert into locations (code, name, is_warehouse, sort_order) values
  ('WH',    'Main Warehouse', true,  0),
  ('FSL',   'FSL',            false, 1),
  ('EXT',   'EXT',            false, 2),
  ('NEST',  'NEST',           false, 3),
  ('DHA',   'DHA',            false, 4),
  ('CLF',   'CLF',            false, 5),
  ('CORTI', 'CORTI',          false, 6)
on conflict (code) do nothing;

-- ---------------------------------------------------------------------------
-- Profiles: one per auth user. role = 'admin' | 'branch'; branch users carry
-- a branch code.
-- ---------------------------------------------------------------------------
create table if not exists profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  full_name  text,
  role       text not null default 'branch' check (role in ('admin','branch')),
  branch     text references locations(code),    -- null for admin
  created_at timestamptz not null default now()
);

create or replace function current_role_code() returns text
  language sql stable security definer set search_path = public as
$$ select role from profiles where id = auth.uid() $$;

create or replace function current_branch() returns text
  language sql stable security definer set search_path = public as
$$ select branch from profiles where id = auth.uid() $$;

create or replace function is_admin() returns boolean
  language sql stable security definer set search_path = public as
$$ select coalesce(current_role_code() = 'admin', false) $$;

-- ---------------------------------------------------------------------------
-- Reference counters: ITM-####, GRN-###, DN-###, TR-###, RQ-###, ISS-###, ADJ-###
-- ---------------------------------------------------------------------------
create table if not exists counters (
  name text primary key,
  n    bigint not null default 0
);

create or replace function next_ref(p_prefix text, p_pad int default 3) returns text
  language plpgsql as
$$
declare v bigint;
begin
  insert into counters(name, n) values (p_prefix, 1)
    on conflict (name) do update set n = counters.n + 1
    returning n into v;
  return p_prefix || '-' || lpad(v::text, p_pad, '0');
end
$$;

-- ---------------------------------------------------------------------------
-- Items (master)
-- ---------------------------------------------------------------------------
create table if not exists items (
  id             uuid primary key default gen_random_uuid(),
  sku            text unique not null,            -- ITM-0001
  name           text not null,
  company        text,                            -- brand (7UP, Harpic, Nestle)
  category       text,
  packaging      text,                            -- BOX / PKT / PCS / KG / BTL / TIN
  pack_size      text,                            -- "100 PCS", "1 KG", "1 LTR"
  unit_price     numeric not null default 0,      -- current rate (Rs per pack)
  branch_reorder int not null default 0,          -- per-branch reorder point (0 = unset)
  wh_buffer      int not null default 0,          -- warehouse buffer / reorder (0 = unset)
  created_at     timestamptz not null default now()
);
create index if not exists items_name_idx on items (lower(name));

-- ---------------------------------------------------------------------------
-- Stock on hand (one row per item+location) — maintained by the movement trigger
-- ---------------------------------------------------------------------------
create table if not exists stock (
  item_id  uuid not null references items(id) on delete cascade,
  location text not null references locations(code),
  qty      numeric not null default 0,
  primary key (item_id, location)
);
create index if not exists stock_location_idx on stock (location);

-- ---------------------------------------------------------------------------
-- Stock movements — the ledger. Every stock change writes one row.
-- qty is signed (+in / -out).
-- ---------------------------------------------------------------------------
create table if not exists stock_movements (
  id       uuid primary key default gen_random_uuid(),
  ts       timestamptz not null default now(),
  type     text not null,                         -- Receipt | Issue | Transfer out | Transfer in | Adjustment
  item_id  uuid not null references items(id),
  qty      numeric not null,
  location text not null references locations(code),
  ref      text,                                  -- GRN-### / DN-### / ISS-### / ADJ-###
  by_user  text
);
create index if not exists mv_item_idx     on stock_movements (item_id);
create index if not exists mv_location_idx on stock_movements (location);
create index if not exists mv_ts_idx       on stock_movements (ts desc);

-- Apply each movement to the on-hand table (running balance per item+location).
create or replace function apply_movement() returns trigger
  language plpgsql as
$$
begin
  insert into stock(item_id, location, qty)
    values (new.item_id, new.location, new.qty)
  on conflict (item_id, location)
    do update set qty = stock.qty + excluded.qty;
  return new;
end
$$;

drop trigger if exists trg_apply_movement on stock_movements;
create trigger trg_apply_movement
  after insert on stock_movements
  for each row execute function apply_movement();

-- ---------------------------------------------------------------------------
-- Receipts & price history (feeds the Reports screen)
-- ---------------------------------------------------------------------------
create table if not exists stock_reports (
  id         uuid primary key default gen_random_uuid(),
  ts         timestamptz not null default now(),
  type       text not null,                       -- Receipt | Price update
  item_id    uuid not null references items(id),
  qty        numeric,                             -- null for price updates
  unit_price numeric,
  total      numeric,                             -- qty * unit_price (receipts)
  prev_price numeric,                             -- old price (price updates)
  ref        text,                                -- GRN-### for receipts
  supplier   text,
  by_user    text
);
create index if not exists rep_ts_idx on stock_reports (ts desc);

-- ---------------------------------------------------------------------------
-- Requisitions (branch -> admin) + lines
-- ---------------------------------------------------------------------------
create table if not exists requisitions (
  id         uuid primary key default gen_random_uuid(),
  ref        text unique not null,                -- RQ-###
  branch     text not null references locations(code),
  raised_by  text,
  note       text,
  status     text not null default 'Pending'      -- Pending | Accepted | Collected | Rejected
             check (status in ('Pending','Accepted','Collected','Rejected')),
  reject_reason text,
  created_at timestamptz not null default now(),
  decided_at  timestamptz,
  collected_at timestamptz
);
create index if not exists req_branch_idx on requisitions (branch);
create index if not exists req_status_idx on requisitions (status);

create table if not exists requisition_lines (
  id              uuid primary key default gen_random_uuid(),
  requisition_id  uuid not null references requisitions(id) on delete cascade,
  item_id         uuid not null references items(id),
  qty             numeric not null,
  collected       numeric not null default 0
);
create index if not exists reqline_req_idx on requisition_lines (requisition_id);

-- ---------------------------------------------------------------------------
-- Dispatches (warehouse -> branch push) + lines
-- ---------------------------------------------------------------------------
create table if not exists dispatches (
  id         uuid primary key default gen_random_uuid(),
  ref        text unique not null,                -- TR-###
  dn         text,                                -- DN-### dispatch note
  to_branch  text not null references locations(code),
  note       text,
  status     text not null default 'Requested'    -- Requested | In transit | Received
             check (status in ('Requested','In transit','Received')),
  created_at timestamptz not null default now(),
  dispatched_at timestamptz,
  received_at   timestamptz
);
create index if not exists disp_branch_idx on dispatches (to_branch);
create index if not exists disp_status_idx on dispatches (status);

create table if not exists dispatch_lines (
  id          uuid primary key default gen_random_uuid(),
  dispatch_id uuid not null references dispatches(id) on delete cascade,
  item_id     uuid not null references items(id),
  qty         numeric not null
);
create index if not exists displine_disp_idx on dispatch_lines (dispatch_id);

-- ============================================================================
-- Row-level security
--   Reads: admin sees all; branch users see only their own branch's rows and
--          the shared item master. Warehouse (WH) stock is hidden from branches.
--   Writes: done by Edge Functions with the service role (bypasses RLS). The
--          policies below allow only safe client writes and block the rest.
-- ============================================================================
alter table locations         enable row level security;
alter table profiles          enable row level security;
alter table items             enable row level security;
alter table stock             enable row level security;
alter table stock_movements   enable row level security;
alter table stock_reports     enable row level security;
alter table requisitions      enable row level security;
alter table requisition_lines enable row level security;
alter table dispatches        enable row level security;
alter table dispatch_lines    enable row level security;

-- Everyone signed in can read the shared reference data
drop policy if exists loc_read on locations;
create policy loc_read on locations for select to authenticated using (true);

drop policy if exists items_read on items;
create policy items_read on items for select to authenticated using (true);

-- Profiles: you can read your own; admin reads all
drop policy if exists prof_self on profiles;
create policy prof_self on profiles for select to authenticated
  using (id = auth.uid() or is_admin());

-- Stock: admin all; branch only their branch (not WH)
drop policy if exists stock_read on stock;
create policy stock_read on stock for select to authenticated
  using (is_admin() or location = current_branch());

-- Movements: admin all; branch only their branch
drop policy if exists mv_read on stock_movements;
create policy mv_read on stock_movements for select to authenticated
  using (is_admin() or location = current_branch());

-- Reports: admin only
drop policy if exists rep_read on stock_reports;
create policy rep_read on stock_reports for select to authenticated
  using (is_admin());

-- Requisitions: admin all; branch only their own
drop policy if exists req_read on requisitions;
create policy req_read on requisitions for select to authenticated
  using (is_admin() or branch = current_branch());

drop policy if exists reqline_read on requisition_lines;
create policy reqline_read on requisition_lines for select to authenticated
  using (exists (select 1 from requisitions r
                 where r.id = requisition_lines.requisition_id
                   and (is_admin() or r.branch = current_branch())));

-- Dispatches: admin all; branch only dispatches to them
drop policy if exists disp_read on dispatches;
create policy disp_read on dispatches for select to authenticated
  using (is_admin() or to_branch = current_branch());

drop policy if exists displine_read on dispatch_lines;
create policy displine_read on dispatch_lines for select to authenticated
  using (exists (select 1 from dispatches d
                 where d.id = dispatch_lines.dispatch_id
                   and (is_admin() or d.to_branch = current_branch())));

-- (No INSERT/UPDATE/DELETE policies for the anon/authenticated client, so all
--  writes must go through the service-role Edge Functions. The service role
--  bypasses RLS entirely.)
