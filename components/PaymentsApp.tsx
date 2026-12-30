"use client";
import { useState } from "react";
import { Coins, ShoppingCart } from "lucide-react";
import type { Profile } from "@/lib/types";
import { signOut } from "@/lib/api";
import { Toast, InstallApp } from "@/lib/ui";
import { Shell, type NavGroup } from "@/components/Shell";
import { GrnReceipts, PurchaseByVendor } from "@/components/AdminApp";

type Tab = "receiving" | "purchase";
const TITLES: Record<Tab, string> = { receiving: "Receiving — bills & payments", purchase: "Purchase order" };

// Umair's view: read-only Receiving (check items & bills, mark GRNs paid) plus
// the grouped Purchase Order so he can print a PO per vendor.
export function PaymentsApp({ profile }: { profile: Profile }) {
  const [tab, setTab] = useState<Tab>("receiving");
  const [toast, setToast] = useState<string | null>(null);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 3000); };
  const groups: NavGroup[] = [{ group: "Payments", items: [
    { key: "receiving", label: "Receiving", icon: <Coins size={18} /> },
    { key: "purchase", label: "Purchase order", icon: <ShoppingCart size={18} /> },
  ] }];
  return (
    <Shell brandSub="Payments" groups={groups} active={tab} onNav={(k) => setTab(k as Tab)}
      whoName={profile.full_name ?? "Payments"} whoSub={profile.email ?? "Payments"} onSignOut={() => signOut()}
      title={TITLES[tab]} topRight={<><div className="spacer-top" /><InstallApp /></>}>
      {tab === "receiving" && <>
        <div className="hint">Review each GRN — open it to check the items received and view the bills. When a bill is paid, click <b>Mark paid</b>; the admin is notified and the GRN shows a <b>PAID</b> stamp.</div>
        <GrnReceipts canEdit={false} canUpload={false} canPay flash={flash} />
      </>}
      {tab === "purchase" && <>
        <div className="hint">Items below their reorder level, grouped by vendor / company / market. Open a group and <b>Print PO</b> to print that vendor&apos;s purchase order.</div>
        <PurchaseByVendor flash={flash} />
      </>}
      <Toast msg={toast} />
    </Shell>
  );
}
