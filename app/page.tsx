"use client";
import { useEffect, useState } from "react";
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

export default function Page() {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    async function loadProfile() {
      try { const p = await fetchProfile(); if (mounted) { setProfile(p); setErr(null); } }
      catch (e) { if (mounted) setErr(e instanceof Error ? e.message : "Could not load profile"); }
    }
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
      if (event === "SIGNED_OUT") { setSignedIn(false); setProfile(null); setReady(true); return; }
      if (session) {
        setSignedIn(true);
        // only (re)load the profile on a genuine sign-in, not on every token refresh
        if (event === "SIGNED_IN" || event === "INITIAL_SESSION") loadProfile();
        setReady(true);
      }
    });
    return () => { mounted = false; sub.subscription.unsubscribe(); };
  }, []);

  if (!ready) return <div className="login"><div className="sub">Loading…</div></div>;
  if (!signedIn) return <Login />;

  if (err || !profile) {
    return (
      <div className="login">
        <div className="card" style={{ textAlign: "center" }}>
          <p className="strong" style={{ marginBottom: 6 }}>{err ?? "No supply-portal access yet."}</p>
          <p className="sub" style={{ marginBottom: 16 }}>Ask an admin to add your profile, or sign in with a supply account.</p>
          <button className="btn sec" onClick={() => signOut()}>Sign out</button>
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
  return <BranchApp profile={profile} />;
}
