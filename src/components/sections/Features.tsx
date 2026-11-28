import {
  BellRing,
  Globe,
  Heart,
  MessageCircle,
  Sparkles,
  Video,
  type LucideIcon,
} from "lucide-react";
import { features } from "@/lib/content";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Stagger, StaggerItem } from "@/components/ui/Reveal";

const icons: Record<string, LucideIcon> = {
  MessageCircle,
  Globe,
  Video,
  Heart,
  BellRing,
  Sparkles,
};

export function Features() {
  return (
    <section id="features" className="relative scroll-mt-24 py-20 sm:py-28">
      <div className="pointer-events-none absolute left-1/2 top-1/2 -z-10 h-[30rem] w-[30rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-600/20 blur-[140px]" />
      <div className="container-x">
        <SectionHeading
          eyebrow="Features"
          title="Built for the dates you can't afford to miss"
          body="Everything you need to make someone feel remembered, without the mental load."
        />

        <Stagger className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => {
            const Icon = icons[f.icon];
            return (
              <StaggerItem key={f.title}>
                <article className="glass group relative h-full overflow-hidden rounded-2xl p-6 transition duration-300 hover:-translate-y-1 hover:bg-white/[0.07]">
                  <div className="pointer-events-none absolute -right-10 -top-10 size-32 rounded-full bg-gradient-to-br from-brand-500/20 to-accent-500/10 blur-2xl transition group-hover:scale-150" />
                  <div className="flex items-start justify-between">
                    <span className="grid size-11 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-accent-500 text-white shadow-lg shadow-brand-500/30">
                      <Icon className="size-5" />
                    </span>
                    {"badge" in f && f.badge ? (
                      <span className="rounded-full border border-gold-400/40 bg-gold-400/10 px-2.5 py-1 text-[11px] font-semibold text-gold-300">
                        {f.badge}
                      </span>
                    ) : null}
                  </div>
                  <h3 className="mt-5 font-display text-lg font-semibold">{f.title}</h3>
                  <p className="mt-2 text-sm text-muted sm:text-[15px]">{f.body}</p>
                </article>
              </StaggerItem>
            );
          })}
        </Stagger>
      </div>
    </section>
  );
}
