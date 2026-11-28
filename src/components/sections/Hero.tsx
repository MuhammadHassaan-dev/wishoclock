import { ArrowRight, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";
import { HeroCanvas } from "@/components/three/HeroCanvas";

const stats = [
  { value: "12:00 AM", label: "delivered in their time zone" },
  { value: "2 channels", label: "WhatsApp + email" },
  { value: "60 sec", label: "to schedule a greeting" },
];

export function Hero() {
  return (
    <section className="relative overflow-hidden pt-28 sm:pt-32 lg:pt-36">
      <div className="grid-bg pointer-events-none absolute inset-0 -z-10" />
      <div className="pointer-events-none absolute -top-40 left-1/2 -z-10 h-[32rem] w-[48rem] -translate-x-1/2 rounded-full bg-brand-600/30 blur-[120px]" />
      <div className="pointer-events-none absolute -right-40 top-40 -z-10 h-80 w-80 rounded-full bg-accent-500/20 blur-[100px]" />

      <div className="container-x grid items-center gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-6">
        <div className="relative z-10 max-w-xl">
          <Reveal>
            <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-brand-100">
              <span className="size-1.5 rounded-full bg-accent-400 animate-pulse" />
              Personal video greetings, perfectly timed
            </p>
          </Reveal>

          <Reveal delay={0.08}>
            <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.05] tracking-tight text-balance sm:text-5xl lg:text-6xl xl:text-7xl">
              Never miss a <span className="text-gradient">moment</span> that
              matters
            </h1>
          </Reveal>

          <Reveal delay={0.16}>
            <p className="mt-6 max-w-lg text-base text-muted text-pretty sm:text-lg">
              Birthdays, anniversaries, work milestones. Record a short video
              once, and we deliver it on WhatsApp and email at midnight in
              their time zone, so you&apos;re always the first to say it.
            </p>
          </Reveal>

          <Reveal delay={0.24} className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button href="#cta" size="lg">
              Schedule your first greeting
              <ArrowRight className="size-4" />
            </Button>
            <Button href="#how-it-works" variant="secondary" size="lg">
              <PlayCircle className="size-5" />
              See how it works
            </Button>
          </Reveal>

          <Reveal delay={0.32}>
            <dl className="mt-10 grid grid-cols-3 gap-4 border-t border-border/60 pt-6">
              {stats.map((s) => (
                <div key={s.label}>
                  <dt className="sr-only">{s.label}</dt>
                  <dd className="font-display text-lg font-bold sm:text-2xl">{s.value}</dd>
                  <dd className="mt-1 text-xs text-muted sm:text-sm">{s.label}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </div>

        <div className="relative h-[20rem] w-full sm:h-[26rem] lg:h-[34rem]">
          <HeroCanvas />
        </div>
      </div>
    </section>
  );
}
