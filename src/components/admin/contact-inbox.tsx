import Link from "next/link";
import { CONTACT_STATUSES, contactInboxHref, type ContactInbox } from "@/lib/queries/admin-contacts";

function receivedAt(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "日時不明" : new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo", dateStyle: "medium", timeStyle: "short",
  }).format(date);
}

export function ContactInboxView({ inbox }: { inbox: ContactInbox }) {
  return <>
    <form action="/admin/contacts" method="get" className="mt-6 flex flex-wrap items-end gap-3">
      <label className="text-sm text-slate-300">ステータス
        <select name="status" defaultValue={inbox.status} className="mt-2 block min-h-11 rounded-lg border border-slate-700 bg-slate-900 px-3">
          <option value="all">すべて</option>
          {Object.entries(CONTACT_STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <button type="submit" className="min-h-11 rounded-lg bg-violet-600 px-4 text-sm font-medium hover:bg-violet-500">表示する</button>
      <a href={contactInboxHref(inbox.status, inbox.page)} className="inline-flex min-h-11 items-center px-2 text-sm text-violet-300 underline underline-offset-4">最新の情報に更新</a>
    </form>
    <p className="mt-4 text-xs leading-6 text-slate-400">閲覧用の一覧です。開いても既読にはなりません。返信は表示されたメールアドレス宛てに別途行ってください。</p>

    {inbox.error ? <div role="alert" className="mt-6 rounded-xl border border-red-900 bg-red-950/30 p-5">
      <p className="font-medium text-red-200">お問い合わせを取得できませんでした。</p>
      <p className="mt-2 text-sm text-slate-300">時間をおいて「最新の情報に更新」をお試しください。</p>
    </div> : <>
      <p className="mt-6 text-sm text-slate-400">{inbox.page}ページ目・{inbox.messages.length}件を表示（受信日時の新しい順／日本時間）</p>
      {inbox.messages.length === 0 ? <p className="mt-4 rounded-xl border border-slate-800 p-6 text-sm text-slate-300">
        {inbox.page > 1 ? "このページにお問い合わせはありません。前のページに戻って確認してください。" : inbox.status === "all" ? "お問い合わせはまだありません。" : "このステータスのお問い合わせはありません。"}
      </p> : <div className="mt-4 space-y-3">
        {inbox.messages.map(message => <details key={message.id} className="min-w-0 rounded-xl border border-slate-800 bg-slate-900/40 p-4 open:border-violet-800">
          <summary className="cursor-pointer text-sm marker:text-violet-400">
            <span className="ml-1 inline-block max-w-full align-top [overflow-wrap:anywhere]">
              <span className="mb-2 flex flex-wrap items-center gap-2">
                <span className={`rounded px-2 py-1 text-xs ${message.status === "unread" ? "bg-violet-900 text-violet-100" : "bg-slate-800 text-slate-300"}`}>
                  {Object.hasOwn(CONTACT_STATUSES, message.status) ? CONTACT_STATUSES[message.status as keyof typeof CONTACT_STATUSES] : "不明"}
                </span>
                <span className="text-xs text-slate-400">{receivedAt(message.created_at)}</span>
              </span>
              <span className="block font-semibold text-slate-100">{message.subject}</span>
              <span className="mt-1 block text-slate-400">{message.name}</span>
            </span>
          </summary>
          <dl className="mt-4 space-y-4 border-t border-slate-800 pt-4 text-sm [overflow-wrap:anywhere]">
            <div><dt className="text-xs text-slate-500">メールアドレス</dt><dd className="mt-1"><a href={`mailto:${encodeURIComponent(message.email)}`} className="text-violet-300 underline underline-offset-4">{message.email}</a></dd></div>
            <div><dt className="text-xs text-slate-500">お問い合わせ内容</dt><dd className="mt-2 whitespace-pre-wrap leading-7 text-slate-200">{message.message}</dd></div>
          </dl>
        </details>)}
      </div>}
    </>}
    <nav aria-label="お問い合わせのページ切替" className="mt-6 flex flex-wrap items-center gap-4 text-sm">
      {inbox.page > 1 && <><Link href={contactInboxHref(inbox.status, inbox.page - 1)} className="inline-flex min-h-11 items-center text-violet-300 underline">前のページ</Link><Link href={contactInboxHref(inbox.status, 1)} className="inline-flex min-h-11 items-center text-violet-300 underline">最初のページ</Link></>}
      {!inbox.error && inbox.hasNext && <Link href={contactInboxHref(inbox.status, inbox.page + 1)} className="inline-flex min-h-11 items-center text-violet-300 underline">次のページ</Link>}
    </nav>
  </>;
}
