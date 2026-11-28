import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";
import { siteConfig } from "@/lib/site";
import { getPublicGreeting } from "@/server/services/greetings";
import { ViewBeacon } from "./ViewBeacon";

/**
 * Rendered fully at request time (no static shell) so unknown or not-yet-due
 * slugs return a real 404 status and link previews get complete HTML.
 */
export const instant = false;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const g = await getPublicGreeting(slug);
  if (!g) return { title: "Greeting not found", robots: { index: false } };
  const title = `${g.headline}, ${g.recipientName}! A greeting from ${g.senderName}`;
  return {
    title,
    description: g.message ? g.message.slice(0, 160) : `${g.senderName} sent ${g.recipientName} a ${g.occasion.toLowerCase()} greeting.`,
    robots: { index: false, follow: false },
    openGraph: {
      title,
      type: "video.other",
      images: g.thumbnailUrl ? [{ url: g.thumbnailUrl, width: 960, height: 540 }] : undefined,
      videos: g.videoUrl ? [{ url: g.videoUrl, type: "video/mp4" }] : undefined,
    },
    twitter: { card: g.thumbnailUrl ? "summary_large_image" : "summary", title },
  };
}

export default async function GreetingPage({ params }: Props) {
  const { slug } = await params;
  const g = await getPublicGreeting(slug);
  if (!g) notFound();

  return (
    <main className="relative flex flex-1 flex-col items-center overflow-hidden">
      <div className="grid-bg pointer-events-none absolute inset-0 -z-10" />
      <div className="pointer-events-none absolute -top-40 left-1/2 -z-10 h-[32rem] w-[48rem] -translate-x-1/2 rounded-full bg-brand-600/30 blur-[120px]" />
      <div className="pointer-events-none absolute -right-40 top-60 -z-10 h-80 w-80 rounded-full bg-accent-500/20 blur-[100px]" />
      <header className="container-x flex w-full items-center justify-between py-5">
        <Logo />
        <span className="text-xs text-muted">{siteConfig.tagline}</span>
      </header>

      <article className="container-x relative z-10 flex w-full max-w-2xl flex-col items-center py-10 text-center sm:py-16">
        <ViewBeacon slug={g.slug} />
        <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-brand-100">
          🎉 A greeting from {g.senderName}
        </p>
        <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.05] tracking-tight text-balance sm:text-5xl lg:text-6xl">
          {g.headline}, <span className="text-gradient">{g.recipientName}</span>!
        </h1>
        {g.milestone ? (
          <p className="mt-3 text-lg text-muted">
            {g.occasion === "Birthday" ? `Here's to ${g.milestone} wonderful years.` : `${g.milestone} years today.`}
          </p>
        ) : null}

        {g.videoUrl ? (
          <div className="glow-ring mt-8 w-full overflow-hidden rounded-3xl border border-white/10 bg-black">
            <video
              className="aspect-video w-full"
              src={g.videoUrl}
              poster={g.thumbnailUrl ?? undefined}
              controls
              playsInline
              preload="metadata"
            />
          </div>
        ) : null}

        {g.message ? (
          <blockquote className="glass mt-8 w-full rounded-3xl p-6 text-left text-base leading-relaxed whitespace-pre-wrap sm:p-8 sm:text-lg">
            {g.message}
            <footer className="mt-4 text-sm text-muted">— {g.senderName}</footer>
          </blockquote>
        ) : null}

        <div className="mt-12 flex flex-col items-center gap-3 border-t border-border/60 pt-8">
          <p className="text-sm text-muted">Never forget a special date for someone you love.</p>
          <Button href="/">Create your own greeting</Button>
        </div>
      </article>
    </main>
  );
}
