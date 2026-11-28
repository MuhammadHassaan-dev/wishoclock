import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";

export function CTA() {
  return (
    <section id="cta" className="scroll-mt-24 py-16 sm:py-24">
      <div className="container-x">
        <Reveal>
          <div className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-gradient-to-br from-brand-600 via-brand-500 to-accent-500 px-6 py-14 text-center shadow-[0_30px_80px_-30px_rgba(109,93,252,0.8)] sm:px-12 sm:py-20">
            <div className="pointer-events-none absolute -left-20 -top-20 size-72 rounded-full bg-white/20 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -right-16 size-80 rounded-full bg-gold-400/30 blur-3xl" />
            <h2 className="relative font-display text-3xl font-extrabold tracking-tight text-white text-balance sm:text-4xl lg:text-5xl">
              Someone you love has a birthday coming up.
            </h2>
            <p className="relative mx-auto mt-4 max-w-xl text-base text-white/85 sm:text-lg">
              Record a 20-second video today. We&apos;ll make sure it arrives at
              midnight, wherever they are.
            </p>
            <form
              className="relative mx-auto mt-8 flex max-w-md flex-col gap-3 sm:flex-row"
              action="/sign-up"
              method="get"
            >
              <label htmlFor="cta-email" className="sr-only">
                Email address
              </label>
              <input
                id="cta-email"
                name="email"
                type="email"
                required
                placeholder="you@example.com"
                className="h-13 flex-1 rounded-full border border-white/30 bg-white/15 px-5 text-white placeholder:text-white/60 backdrop-blur focus:outline-none focus:ring-2 focus:ring-white/70"
              />
              <Button
                type="submit"
                size="lg"
                className="!bg-white !bg-none !text-brand-700 shadow-xl hover:!shadow-2xl"
              >
                Get started free
                <ArrowRight className="size-4" />
              </Button>
            </form>
            <p className="relative mt-4 text-xs text-white/70">
              Free to start. No credit card required.
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
