"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { fetchProfile, signOut } from "@/lib/api";
import type { Profile } from "@/lib/types";
import { Login } from "@/components/Login";
import { AdminApp } from "@/components/AdminApp";
import { BranchApp } from "@/components/BranchApp";
import { FnBApp } from "@/components/FnBApp";
import { ApproverApp } from "@/components/ApproverApp";
import { ReceiverApp } from "@/components/ReceiverApp";
import { DispatcherApp } from "@/components/DispatcherApp";
import { HousekeepingApp } from "@/components/HousekeepingApp";
import { AccountsApp } from "@/components/AccountsApp";
import { RiderApp } from "@/components/RiderApp";
import { PaymentsApp } from "@/components/PaymentsApp";

export default function Page() {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const profileRef = useRef<Profile | null>(null);
  const loadingRef = useRef(false);

  // Resilient profile load: retries a few times so a single network blip or a
  // token mid-refresh doesn't strand a real user on the "no access" screen.
  const loadProfile = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true; setLoading(true);
    let lastErr: string | null = null;
    for (let i = 0; i < 4; i++) {
      try {
        const p = await fetchProfile();
        if (p) { profileRef.current = p; setProfile(p); setErr(null); setLoading(false); loadingRef.current = false; return; }
        lastErr = "No supply-portal access yet.";
      } catch (e) { lastErr = e instanceof Error ? e.message : "Could not load profile"; }
      await new Promise((r) => setTimeout(r, 700 * (i + 1)));
    }
    setErr(lastErr ?? "Could not load profile"); setLoading(false); loadingRef.current = false;
  }, []);

  useEffect(() => {
    let mounted = true;
    // Initial check
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      if (data.session) { setSignedIn(true); await loadProfile(); }
      else { setSignedIn(false); setProfile(null); }
      setReady(true);
    });
    // React to auth changes WITHOUT flipping to the login screen on token refreshes.
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === "SIGNED_OUT") { profileRef.current = null; setSignedIn(false); setProfile(null); setReady(true); return; }
      if (session) {
        setSignedIn(true); setReady(true);
        // Always reload on a genuine sign-in; on refresh / initial session only if we don't already have a profile.
        if (event === "SIGNED_IN") loadProfile();
        else if (!profileRef.current) loadProfile();
      }
    });
    // Recover when a backgrounded tab/PWA comes back: re-fetch the profile if it's missing.
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      supabase.auth.getSession().then(({ data }) => {
        if (!mounted) return;
        if (data.session) { setSignedIn(true); if (!profileRef.current) loadProfile(); }
      });
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => { mounted = false; sub.subscription.unsubscribe(); document.removeEventListener("visibilitychange", onVisible); };
  }, [loadProfile]);

  if (!ready) return <div className="login"><div className="sub">Loading…</div></div>;
  if (!signedIn) return <Login />;

  if (loading && !profile) return <div className="login"><div className="sub">Loading…</div></div>;

  if (err || !profile) {
    return (
      <div className="login">
        <div className="card" style={{ textAlign: "center" }}>
          <p className="strong" style={{ marginBottom: 6 }}>{err ?? "No supply-portal access yet."}</p>
          <p className="sub" style={{ marginBottom: 16 }}>This can be a temporary connection problem. Try again, or ask an admin if it keeps happening.</p>
          <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
            <button className="btn" disabled={loading} onClick={() => loadProfile()}>{loading ? "Trying…" : "Try again"}</button>
            <button className="btn sec" onClick={() => signOut()}>Sign out</button>
          </div>
        </div>
      </div>
    );
  }

  if (profile.role === "admin") return <AdminApp profile={profile} />;
  if (profile.role === "fnb") return <FnBApp profile={profile} />;
  if (profile.role === "approver") return <ApproverApp profile={profile} />;
  if (profile.role === "receiver") return <ReceiverApp profile={profile} />;
  if (profile.role === "dispatcher") return <DispatcherApp profile={profile} />;
  if (profile.role === "housekeeping") return <HousekeepingApp profile={profile} />;
  if (profile.role === "accounts") return <AccountsApp profile={profile} />;
  if (profile.role === "rider") return <RiderApp profile={profile} />;
  if (profile.role === "payments") return <PaymentsApp profile={profile} />;
  return <BranchApp profile={profile} />;
}
