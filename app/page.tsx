"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { fetchProfile, signOut } from "@/lib/api";
import type { Profile } from "@/lib/types";
import { Login } from "@/components/Login";
import { AdminApp } from "@/components/AdminApp";
import { BranchApp } from "@/components/BranchApp";
import { btnGhost } from "@/lib/ui";

export default function Page() {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    const { data } = await supabase.auth.getSession();
    const has = !!data.session;
    setSignedIn(has);
    if (has) {
      try { setProfile(await fetchProfile()); setErr(null); }
      catch (e) { setErr(e instanceof Error ? e.message : "Could not load profile"); }
    } else { setProfile(null); }
    setReady(true);
  }

  useEffect(() => {
    load();
    const { data: sub } = supabase.auth.onAuthStateChange(() => { load(); });
    return () => sub.subscription.unsubscribe();
  }, []);

  if (!ready) return <div className="flex min-h-screen items-center justify-center text-sm text-stone-400">Loading…</div>;
  if (!signedIn) return <Login />;

  if (err || !profile) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-4 text-center">
        <p className="text-sm text-stone-600">{err ?? "Your account has no supply-portal access yet."}</p>
        <p className="text-xs text-stone-400">Ask an admin to add your profile, or sign in with a supply account.</p>
        <button onClick={() => signOut()} className={btnGhost}>Sign out</button>
      </div>
    );
  }

  return profile.role === "admin" ? <AdminApp profile={profile} /> : <BranchApp profile={profile} />;
}
