import { Breadcrumbs } from "@/components/breadcrumbs";
import { ContactInboxView } from "@/components/admin/contact-inbox";
import { loadAdminContacts, type ContactParams } from "@/lib/queries/admin-contacts";

export const dynamic = "force-dynamic";
export const metadata = { title: "お問い合わせ管理", robots: { index: false, follow: false } };

export default async function AdminContactsPage({ searchParams }: { searchParams: Promise<ContactParams> }) {
  const inbox = await loadAdminContacts(await searchParams);
  return <main className="mx-auto max-w-4xl px-5 py-8">
    <Breadcrumbs items={[{ name: "管理", href: "/admin" }, { name: "お問い合わせ" }]} />
    <p className="mt-6 text-xs font-bold tracking-widest text-violet-400">INBOX</p>
    <h1 className="mt-2 text-3xl font-black">お問い合わせ</h1>
    <p className="mt-3 text-sm leading-6 text-slate-400">一般のお問い合わせ、掲載情報の修正、権利・削除依頼を確認できます。件名を開くと本文と連絡先を表示します。</p>
    <ContactInboxView inbox={inbox} />
  </main>;
}
