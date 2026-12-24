"use client";
import Link from "next/link";
import { Clapperboard, Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState } from "react";

export function SiteHeader({ creatorsEnabled = false }: { creatorsEnabled?: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  if (pathname.startsWith("/admin")) return null;
  const isCreatorPage = pathname.startsWith("/creators") || pathname.startsWith("/work/myfans/");
  const links = [
    { href: "/works", label: "AV作品", active: !isCreatorPage && (pathname === "/works" || pathname.startsWith("/work/")) },
    ...(creatorsEnabled ? [{ href: "/creators", label: "個人クリエイター", active: isCreatorPage }] : []),
    { href: "/search", label: "品番検索", active: pathname === "/search" },
    { href: "/rankings/actress", label: "女優", active: pathname.startsWith("/actress/") || pathname === "/rankings/actress" },
    { href: "/genres", label: "カテゴリ", active: pathname === "/genres" || pathname === "/makers" || pathname.startsWith("/genre/") || pathname.startsWith("/maker/") },
    { href: "/ranking", label: "ランキング", active: pathname === "/ranking" },
  ];
  return <header className="border-b border-slate-800/80 bg-slate-950/85 backdrop-blur">
    <p className="bg-amber-950/40 px-3 py-1.5 text-center text-xs text-amber-200">18歳未満の方は利用できません</p>
    <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5">
      <Link href="/" className="flex shrink-0 items-center gap-2 font-bold" onClick={() => setOpen(false)}><span className="grid size-9 place-items-center rounded-xl bg-violet-600"><Clapperboard className="size-5" /></span>おかずDB</Link>
      <nav aria-label="メインメニュー" className="hidden items-center gap-1 text-sm lg:flex">{links.map(link => <Link key={link.href} href={link.href} aria-current={link.active ? "page" : undefined} className={`rounded-lg px-3 py-3 font-semibold transition ${link.active ? "bg-violet-500/15 text-violet-200" : "text-slate-300 hover:bg-white/5 hover:text-white"}`}>{link.label}</Link>)}</nav>
      <button type="button" onClick={() => setOpen(value => !value)} className="grid size-11 place-items-center rounded-full border border-white/10 bg-white/[0.04] text-slate-200 lg:hidden" aria-expanded={open} aria-controls="mobile-navigation" aria-label={open ? "メニューを閉じる" : "メニューを開く"}>{open ? <X className="size-5" /> : <Menu className="size-5" />}</button>
    </div>
    {open && <nav id="mobile-navigation" className="border-t border-white/10 px-5 py-3 lg:hidden" aria-label="スマホメニュー"><div className="mx-auto grid max-w-6xl grid-cols-2 gap-2">{links.map(link => <Link key={link.href} href={link.href} onClick={() => setOpen(false)} aria-current={link.active ? "page" : undefined} className={`rounded-xl border px-4 py-3 text-sm font-semibold ${link.active ? "border-violet-400/30 bg-violet-500/15 text-violet-200" : "border-white/10 bg-white/[0.04] text-slate-200"}`}>{link.label}</Link>)}</div></nav>}
  </header>;
}
