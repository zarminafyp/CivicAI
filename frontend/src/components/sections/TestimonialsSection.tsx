import { Star } from 'lucide-react';
import { Container, SectionHeading, StatusBadge } from '@/components/common';

const SAMPLE_FEEDBACK = [
  {
    name: 'Demonstration Citizen Entry 01',
    area: 'Sector G-9',
    rating: 5,
    quote: 'Tracking ID updates made it clear when the Sewerage team inspected and attached resolution proof photos.',
  },
  {
    name: 'Demonstration Citizen Entry 02',
    area: 'Commercial Market',
    rating: 5,
    quote: 'Being able to submit complaints in Roman Urdu and pin exact map coordinates saves hours of follow-up.',
  },
];

export function TestimonialsSection() {
  return (
    <section className="border-t border-civic-border bg-civic-bg-secondary py-14">
      <Container>
        <SectionHeading
          eyebrow="Citizen Experience (Sample)"
          title="Sample Post-Resolution Feedback"
          rightSlot={<StatusBadge label="Sample Demonstration Content" tone="copper" />}
        />
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          {SAMPLE_FEEDBACK.map((item) => (
            <div
              key={item.name}
              className="rounded-2xl border border-civic-border bg-civic-card p-5"
            >
              <div className="flex items-center gap-1 text-civic-copper-light">
                {Array.from({ length: item.rating }).map((_, idx) => (
                  <Star key={idx} className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                ))}
              </div>
              <p className="mt-3 text-sm leading-relaxed text-civic-text">&ldquo;{item.quote}&rdquo;</p>
              <p className="mt-3 text-xs font-semibold text-civic-muted">
                {item.name} &bull; {item.area}
              </p>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
