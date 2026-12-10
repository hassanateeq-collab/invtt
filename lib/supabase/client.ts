import { createClient } from "@supabase/supabase-js";

// Browser Supabase client, scoped to the dedicated `supply` schema.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(url, anonKey, {
  db: { schema: "supply" },
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});
