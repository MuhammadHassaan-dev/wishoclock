import { Plus } from "lucide-react";
import { faqs } from "@/lib/content";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Reveal } from "@/components/ui/Reveal";

export function FAQ() {
  return (
    <section id="faq" className="scroll-mt-24 py-20 sm:py-28">
      <div className="container-x">
        <SectionHeading eyebrow="FAQ" title="Questions, answered" />
        <div className="mx-auto mt-12 max-w-3xl space-y-3">
          {faqs.map((f, i) => (
            <Reveal key={f.q} delay={i * 0.04}>
              <details className="glass group rounded-2xl">
                <summary className="flex cursor-pointer items-center justify-between gap-4 p-5 text-left font-medium sm:p-6 sm:text-lg">
                  {f.q}
                  <span className="faq-icon grid size-8 shrink-0 place-items-center rounded-full bg-white/5 transition-transform duration-300">
                    <Plus className="size-4" />
                  </span>
                </summary>
                <p className="px-5 pb-5 text-sm text-muted sm:px-6 sm:pb-6 sm:text-base">{f.a}</p>
              </details>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
