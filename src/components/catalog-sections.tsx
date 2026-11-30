import Link from "next/link";

export function CatalogSections({ active, q = "" }: { active: "av" | "creators"; q?: string }) {
  return (
    <nav aria-label="作品の種類" className="flex flex-wrap gap-2">
      {[
        { id: "av", label: "AV作品", href: q ? `/search?q=${encodeURIComponent(q)}` : "/works" },
        { id: "creators", label: "個人クリエイター", href: q ? `/creators/works?q=${encodeURIComponent(q)}` : "/creators" },
      ].map(item => <Link key={item.id} href={item.href} aria-current={active === item.id ? "page" : undefined}
        className={`inline-flex min-h-11 items-center rounded-xl border px-5 text-sm font-bold transition ${active === item.id ? "border-violet-400/40 bg-violet-500/15 text-violet-100" : "border-white/10 text-slate-400 hover:bg-white/5 hover:text-white"}`}>
        {item.label}
      </Link>)}
    </nav>
  );
}
