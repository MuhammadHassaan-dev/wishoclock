"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CalendarClock, LogOut, Send, Settings, Users } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { signOut, useSession } from "@/lib/auth-client";
import { useMe } from "@/lib/hooks";
import { Avatar, Badge } from "./ui";
import { ToastProvider } from "./Toast";

const nav = [
  { href: "/app", label: "Upcoming", icon: CalendarClock, exact: true },
  { href: "/app/people", label: "People", icon: Users },
  { href: "/app/greetings", label: "Greetings", icon: Send },
  { href: "/app/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session, isPending } = useSession();
  const { data: me } = useMe();

  // The proxy only checks the cookie exists; this catches expired/revoked sessions.
  useEffect(() => {
    if (!isPending && !session) router.replace(`/sign-in?next=${encodeURIComponent(pathname)}`);
  }, [isPending, session, router, pathname]);

  const isActive = (href: string, exact?: boolean) => (exact ? pathname === href : pathname.startsWith(href));

  async function handleSignOut() {
    await signOut();
    router.replace("/sign-in");
  }

  return (
    <ToastProvider>
      <div className="flex min-h-dvh">
        {/* Sidebar (desktop) */}
        <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-border/60 bg-white/[0.02] p-5 md:flex">
          <Logo />
          <nav className="mt-8 flex flex-1 flex-col gap-1" aria-label="App">
            {nav.map((n) => {
              const active = isActive(n.href, n.exact);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${active ? "bg-brand-500/20 text-brand-100" : "text-muted hover:bg-white/5 hover:text-foreground"}`}
                >
                  <n.icon className="size-4" />
                  {n.label}
                </Link>
              );
            })}
          </nav>
          {me ? (
            <div className="mt-4 rounded-2xl border border-border bg-white/[0.03] p-3">
              <div className="flex items-center gap-3">
                <Avatar name={me.name} className="size-9 text-xs" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{me.name}</p>
                  <p className="truncate text-xs text-muted">{me.email}</p>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <Badge tone={me.plan === "free" ? "neutral" : "info"} className="capitalize">{me.plan}</Badge>
                <span className="text-xs text-muted">{me.unlimitedVideo ? "Unlimited videos" : `${me.videoCredits} video credit${me.videoCredits === 1 ? "" : "s"}`}</span>
              </div>
              <button type="button" onClick={handleSignOut} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-muted hover:bg-white/5 hover:text-foreground">
                <LogOut className="size-3.5" /> Sign out
              </button>
            </div>
          ) : null}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top bar (mobile) */}
          <header className="sticky top-0 z-40 flex items-center justify-between border-b border-border/60 bg-background/80 px-4 py-3 backdrop-blur md:hidden">
            <Logo />
            {me ? (
              <Link href="/app/settings" aria-label="Settings">
                <Avatar name={me.name} className="size-8 text-xs" />
              </Link>
            ) : null}
          </header>

          <main className="container-x flex-1 py-6 pb-28 md:py-10 md:pb-10">{children}</main>

          {/* Bottom tabs (mobile) */}
          <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-border/60 bg-background/90 backdrop-blur md:hidden" aria-label="App">
            {nav.map((n) => {
              const active = isActive(n.href, n.exact);
              return (
                <Link key={n.href} href={n.href} className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${active ? "text-brand-200" : "text-muted"}`}>
                  <n.icon className="size-5" />
                  {n.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>
    </ToastProvider>
  );
}
