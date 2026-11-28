import { Play } from "lucide-react";
import { steps } from "@/lib/content";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Reveal, Stagger, StaggerItem } from "@/components/ui/Reveal";

function PhoneMockup() {
  return (
    <div className="relative mx-auto w-full max-w-[18rem] animate-float">
      <div className="absolute -inset-6 -z-10 rounded-[3rem] bg-gradient-to-b from-brand-500/30 to-accent-500/20 blur-2xl" />
      <div className="rounded-[2.4rem] border border-white/15 bg-[#0b0a18] p-2.5 shadow-2xl shadow-black/50">
        <div className="rounded-[2rem] bg-[#0f1a14] p-3">
          <div className="mx-auto mb-3 h-1.5 w-16 rounded-full bg-white/15" />
          <div className="mb-3 flex items-center gap-2 text-xs text-white/70">
            <span className="grid size-7 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-accent-500 text-[10px] font-bold text-white">
              W
            </span>
            <div>
              <p className="font-semibold text-white">Wish o&apos;clock</p>
              <p className="text-[10px] text-white/50">Business account</p>
            </div>
            <span className="ml-auto text-[10px] text-white/40">12:00 AM</span>
          </div>

          <div className="rounded-2xl rounded-tl-sm bg-[#1f2c24] p-2 text-[12px] leading-snug text-white/90">
            <div className="relative mb-2 aspect-video overflow-hidden rounded-xl bg-gradient-to-br from-brand-600 via-brand-400 to-accent-500">
              <div className="absolute inset-0 grid place-items-center">
                <span className="grid size-10 place-items-center rounded-full bg-white/90 text-brand-700 shadow-lg">
                  <Play className="ml-0.5 size-4" fill="currentColor" />
                </span>
              </div>
              <span className="absolute bottom-1.5 right-2 rounded bg-black/50 px-1.5 py-0.5 text-[10px] text-white">
                0:24
              </span>
            </div>
            <p>
              🎉 <strong>Happy Birthday, Sara!</strong> You&apos;ve received a
              video greeting from <strong>Hassaan</strong>. Tap to watch 💜
            </p>
            <p className="mt-1 text-right text-[10px] text-white/50">12:00 AM ✓✓</p>
          </div>

          <div className="mt-2 rounded-xl border border-white/10 py-2 text-center text-[12px] font-medium text-sky-300">
            View greeting
          </div>
        </div>
      </div>
    </div>
  );
}

export function HowItWorks() {
  return (
    <section id="how-it-works" className="relative scroll-mt-24 py-20 sm:py-28">
      <div className="container-x">
        <SectionHeading
          eyebrow="How it works"
          title="Three steps. Then forget about forgetting."
          body="Set it up once. We remember the date, the time zone and the person, and handle the delivery."
        />

        <div className="mt-14 grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <Stagger className="order-2 space-y-4 lg:order-1">
            {steps.map((s, i) => (
              <StaggerItem key={s.title}>
                <article className="glass group flex gap-5 rounded-2xl p-5 transition hover:bg-white/[0.07] sm:p-6">
                  <div className="relative shrink-0">
                    <span className="grid size-12 place-items-center rounded-xl bg-gradient-to-br from-brand-500/30 to-accent-500/20 text-2xl">
                      {s.emoji}
                    </span>
                    <span className="absolute -left-1 -top-1 grid size-5 place-items-center rounded-full bg-brand-500 text-[10px] font-bold text-white">
                      {i + 1}
                    </span>
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-semibold">{s.title}</h3>
                    <p className="mt-1.5 text-sm text-muted sm:text-base">{s.body}</p>
                  </div>
                </article>
              </StaggerItem>
            ))}
          </Stagger>

          <Reveal className="order-1 lg:order-2" delay={0.1}>
            <PhoneMockup />
          </Reveal>
        </div>
      </div>
    </section>
  );
}
