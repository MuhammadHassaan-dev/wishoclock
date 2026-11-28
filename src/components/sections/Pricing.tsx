import { Check } from "lucide-react";
import { plans } from "@/lib/content";
import { Button } from "@/components/ui/Button";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Stagger, StaggerItem } from "@/components/ui/Reveal";

export function Pricing() {
  return (
    <section id="pricing" className="relative scroll-mt-24 py-20 sm:py-28">
      <div className="container-x">
        <SectionHeading
          eyebrow="Pricing"
          title="Simple pricing for every relationship"
          body="Start free. Upgrade when you want unlimited videos, or bring it to your whole company."
        />

        <Stagger className="mt-14 grid gap-5 lg:grid-cols-3 lg:items-stretch">
          {plans.map((p) => (
            <StaggerItem key={p.name} className="h-full">
              <article
                className={`relative flex h-full flex-col rounded-3xl p-6 sm:p-8 ${
                  p.highlighted
                    ? "glow-ring bg-gradient-to-b from-brand-600/40 to-brand-900/30 border border-brand-400/40"
                    : "glass"
                }`}
              >
                {p.highlighted ? (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r from-brand-400 to-accent-500 px-3 py-1 text-xs font-semibold text-white shadow-lg">
                    Most popular
                  </span>
                ) : null}
                <h3 className="font-display text-xl font-semibold">{p.name}</h3>
                <p className="mt-1 text-sm text-muted">{p.description}</p>
                <p className="mt-6 flex items-baseline gap-1.5">
                  <span className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
                    {p.price}
                  </span>
                  <span className="text-sm text-muted">{p.period}</span>
                </p>
                <ul className="mt-6 space-y-3 text-sm">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2.5">
                      <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-brand-500/20 text-brand-200">
                        <Check className="size-3" strokeWidth={3} />
                      </span>
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-8 pt-2">
                  <Button
                    href="#cta"
                    variant={p.highlighted ? "primary" : "secondary"}
                    className="w-full"
                    size="lg"
                  >
                    {p.cta}
                  </Button>
                </div>
              </article>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}
