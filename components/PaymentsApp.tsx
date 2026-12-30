"use client";
import { useState } from "react";
import { Coins } from "lucide-react";
import type { Profile } from "@/lib/types";
import { signOut } from "@/lib/api";
import { Toast, InstallApp } from "@/lib/ui";
import { Shell, type NavGroup } from "@/components/Shell";
import { GrnReceipts } from "@/components/AdminApp";

// Umair's view: read-only Receiving. He checks each GRN's items and bills and
// marks it "Paid" — which notifies the admin and stamps the printed GRN.
export function PaymentsApp({ profile }: { profile: Profile }) {
  const [toast, setToast] = useState<string | null>(null);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 3000); };
  const groups: NavGroup[] = [{ group: "Payments", items: [{ key: "receiving", label: "Receiving", icon: <Coins size={18} /> }] }];
  return (
    <Shell brandSub="Payments" groups={groups} active="receiving" onNav={() => {}}
      whoName={profile.full_name ?? "Payments"} whoSub={profile.email ?? "Payments"} onSignOut={() => signOut()}
      title="Receiving — bills & payments" topRight={<><div className="spacer-top" /><InstallApp /></>}>
      <div className="hint">Review each GRN — open it to check the items received and view the bills. When a bill is paid, click <b>Mark paid</b>; the admin is notified and the GRN shows a <b>PAID</b> stamp.</div>
      <GrnReceipts canEdit={false} canUpload={false} canPay flash={flash} />
      <Toast msg={toast} />
    </Shell>
  );
}
