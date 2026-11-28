import { occasions } from "@/lib/content";
import { Reveal, Stagger, StaggerItem } from "@/components/ui/Reveal";

export function Occasions() {
  return (
    <section aria-labelledby="occasions-title" className="py-12 sm:py-16">
      <div className="container-x">
        <Reveal className="text-center">
          <h2 id="occasions-title" className="font-display text-xl font-semibold text-muted sm:text-2xl">
            Every occasion worth remembering
          </h2>
        </Reveal>
        <Stagger className="mt-8 flex flex-wrap justify-center gap-3">
          {occasions.map((o) => (
            <StaggerItem key={o.label}>
              <span className="glass inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium transition hover:-translate-y-0.5 hover:bg-white/10 sm:text-base">
                <span aria-hidden>{o.emoji}</span>
                {o.label}
              </span>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}
