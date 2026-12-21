import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

export const CONTACT_PAGE_SIZE = 25;
const MAX_PAGE = 10000;
export const CONTACT_STATUSES = {
  unread: "未読",
  read: "既読",
  resolved: "対応済み",
  spam: "迷惑メール",
} as const;
export type ContactStatus = keyof typeof CONTACT_STATUSES;
export type ContactParams = Record<string, string | string[] | undefined>;
export type ContactMessage = Pick<Database["public"]["Tables"]["contact_messages"]["Row"],
  "id" | "name" | "email" | "subject" | "message" | "status" | "created_at">;
export type ContactInbox = {
  status: ContactStatus | "all";
  page: number;
  messages: ContactMessage[];
  hasNext: boolean;
  error: boolean;
};

export function contactFilters(params: ContactParams) {
  const status: ContactInbox["status"] = typeof params.status === "string" && Object.hasOwn(CONTACT_STATUSES, params.status)
    ? params.status as ContactStatus : "all";
  const rawPage = typeof params.page === "string" && /^[1-9]\d{0,4}$/.test(params.page)
    ? Number(params.page) : 1;
  const page = Math.min(rawPage, MAX_PAGE);
  return { status, page };
}

export function contactInboxHref(status: ContactInbox["status"], page: number) {
  const params = new URLSearchParams();
  if (status !== "all") params.set("status", status);
  if (page > 1) params.set("page", String(page));
  return `/admin/contacts${params.size ? `?${params}` : ""}`;
}

export async function loadAdminContacts(params: ContactParams): Promise<ContactInbox> {
  const filters = contactFilters(params);
  const unavailable: ContactInbox = { ...filters, messages: [], hasNext: false, error: true };
  let supabase: Awaited<ReturnType<typeof createClient>>;
  let authorized = false;
  try {
    supabase = await createClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    authorized = !error && user?.app_metadata?.role === "admin";
  } catch {
    // Do not expose contact content or authentication/database details in logs.
    console.error("Failed to authenticate contact inbox access");
    return unavailable;
  }
  if (!authorized) {
    redirect(`/admin/login?next=${encodeURIComponent(contactInboxHref(filters.status, filters.page))}`);
  }

  try {
    // Use the authenticated client so the existing admin-only RLS policy still applies.
    let query = supabase.from("contact_messages")
      .select("id,name,email,subject,message,status,created_at")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });
    if (filters.status !== "all") query = query.eq("status", filters.status);
    const from = (filters.page - 1) * CONTACT_PAGE_SIZE;
    const { data, error } = await query.range(from, from + CONTACT_PAGE_SIZE);
    if (error || data === null) throw new Error("Contact query failed");
    return { ...filters, messages: data.slice(0, CONTACT_PAGE_SIZE),
      hasNext: data.length > CONTACT_PAGE_SIZE && filters.page < MAX_PAGE, error: false };
  } catch {
    console.error("Failed to load contact inbox");
    return unavailable;
  }
}
