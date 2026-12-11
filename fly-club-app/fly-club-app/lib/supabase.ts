import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co",
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "placeholder-key"
);

export type Member = { id: number; name: string; Membership_Number: number | null };
export type EventRow = { id: number; event_date: string; description: string; match_type: "club" | "state" | "registered" };

export type EventFile = { id: number; event_id: number; name: string; path: string };

export const eventFileUrl = (path: string) =>
  supabase.storage.from("event-files").getPublicUrl(path).data.publicUrl;
