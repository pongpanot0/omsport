import { ArrowRight, BarChart3, Boxes, CheckCircle2, ShieldCheck } from 'lucide-react';
import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-3 font-semibold tracking-tight">
          <span className="grid h-9 w-9 place-items-center rounded bg-sky-400 text-slate-950">BO</span>
          Business Operations
        </div>
        <Link href="/login" className="text-sm font-medium text-slate-300 hover:text-white">Sign in</Link>
      </header>
      <section className="mx-auto grid max-w-6xl gap-12 px-6 pb-20 pt-16 lg:grid-cols-[1.2fr_.8fr] lg:pt-28">
        <div>
          <p className="mb-5 text-xs font-semibold uppercase tracking-[0.2em] text-sky-300">Multi-branch operations, under control</p>
          <h1 className="max-w-3xl text-5xl font-semibold tracking-tight text-white sm:text-6xl">Move work from scattered handoffs to a visible operating system.</h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-300">A production-ready SaaS for distributors and growing operations teams: branch-aware inventory, orders, approvals, audit trails, and role-based access in one workspace.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/login" className="inline-flex items-center gap-2 rounded bg-sky-400 px-5 py-3 text-sm font-semibold text-slate-950 hover:bg-sky-300">Open demo workspace <ArrowRight className="h-4 w-4" /></Link>
            <a href="#case-study" className="rounded border border-slate-700 px-5 py-3 text-sm font-semibold text-slate-200 hover:border-slate-500">Read the case study</a>
          </div>
          <p className="mt-4 text-sm text-slate-400">Demo: <span className="font-medium text-slate-200">demo@example.com</span> · Demo1234! · abc-distribution</p>
        </div>
        <div className="border border-slate-800 bg-slate-900/70 p-6 shadow-2xl shadow-sky-950/30">
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">Today&apos;s operating picture</p>
          <div className="mt-6 grid grid-cols-2 gap-px bg-slate-800">
            {[['5','Branches online'], ['1,000','Seeded orders'], ['100','Catalog products'], ['4','Permission roles']].map(([value, label]) => <div key={label} className="bg-slate-900 p-5"><p className="text-3xl font-semibold text-white">{value}</p><p className="mt-1 text-sm text-slate-400">{label}</p></div>)}
          </div>
          <div className="mt-6 border-l-2 border-sky-400 pl-4 text-sm leading-6 text-slate-300">“A manager can approve a branch order with its stock reservation and audit history in the same workflow.”</div>
        </div>
      </section>
      <section id="case-study" className="border-y border-slate-800 bg-slate-900/40">
        <div className="mx-auto grid max-w-6xl gap-8 px-6 py-16 md:grid-cols-3">
          <article><p className="text-sm font-semibold text-sky-300">The problem</p><h2 className="mt-3 text-xl font-semibold">Spreadsheets don&apos;t encode operational rules.</h2><p className="mt-3 text-sm leading-6 text-slate-400">Inventory, approvals, and customer orders drift apart when every branch has its own source of truth.</p></article>
          <article><p className="text-sm font-semibold text-sky-300">The solution</p><h2 className="mt-3 text-xl font-semibold">One tenant-safe workspace.</h2><p className="mt-3 text-sm leading-6 text-slate-400">PostgreSQL RLS and application tenant context isolate organizations while branch access limits what staff can see.</p></article>
          <article><p className="text-sm font-semibold text-sky-300">The proof</p><h2 className="mt-3 text-xl font-semibold">Designed for real workflows.</h2><p className="mt-3 text-sm leading-6 text-slate-400">Order state transitions reserve and fulfill stock, route approvals, and leave a durable timeline.</p></article>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-6 py-16">
        <div className="grid gap-6 md:grid-cols-3">
          {[[Boxes,'Branch-aware inventory'],[ShieldCheck,'Tenant isolation and RBAC'],[BarChart3,'Realtime KPIs and exports']].map(([Icon, title]) => { const FeatureIcon = Icon as typeof Boxes; return <div key={title as string} className="border border-slate-800 p-6"><FeatureIcon className="h-5 w-5 text-sky-300" /><h2 className="mt-4 font-semibold text-white">{title as string}</h2><p className="mt-2 text-sm leading-6 text-slate-400">NestJS, Next.js, PostgreSQL, Redis, MinIO, and Docker Compose—organized as a maintainable monorepo.</p></div>; })}
        </div>
        <div className="mt-12 flex items-start gap-3 border border-slate-800 bg-slate-900 p-5 text-sm text-slate-300"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-sky-300" /><p><span className="font-semibold text-white">Demo personas:</span> Sign in as the seeded manager to manage branches and approve orders. Staff accounts demonstrate restricted navigation and branch-aware access.</p></div>
      </section>
    </main>
  );
}
