import { useReducedMotion } from 'framer-motion';
import {
  Brain,
  Building2,
  CheckCircle2,
  CopyCheck,
  Languages,
  MapPinned,
} from 'lucide-react';
import { useState } from 'react';
import aiPosterImg from '@/assets/images/civic-demo-poster.jpg';
import aiOpsVideo from '@/assets/videos/civic-ai-ops.mp4';
import { ScrollReveal } from '@/components/animations';
import { Container, SectionHeading, StatusBadge } from '@/components/common';

const CAPABILITIES = [
  {
    id: 'multilingual',
    title: 'Multilingual Complaint Classification',
    description:
      'Analyses complaint descriptions written in English, Urdu, and Roman Urdu to provide suggested civic issue categories and confidence insights for intake teams.',
    badge: 'Language Support',
    tone: 'sage' as const,
    icon: Languages,
  },
  {
    id: 'duplicates',
    title: 'Similar Complaint Detection',
    description:
      'Flags potentially related reports submitted in the same area while checking separate incident dates, ensuring authorized staff review matches without merging records automatically.',
    badge: 'Duplicate Guard',
    tone: 'sage' as const,
    icon: CopyCheck,
  },
  {
    id: 'hotspots',
    title: 'Geographic Hotspot Analysis',
    description:
      'Identifies spatial clusters of recurring civic concerns using anonymized complaint locations so municipal planners can coordinate long-term neighborhood repairs.',
    badge: 'Spatial Insights',
    tone: 'sage' as const,
    icon: MapPinned,
  },
  {
    id: 'routing',
    title: 'Department Routing & Human Oversight',
    description:
      'Routes complaints directly to the responsible service department by selected issue category, while authorized administrators review AI suggestions, adjust assignments, and dispatch field officers.',
    badge: 'Supervised Workflow',
    tone: 'accent' as const,
    icon: Building2,
  },
] as const;

export function AIIntelligenceSection() {
  const prefersReducedMotion = useReducedMotion();
  const [videoFailed, setVideoFailed] = useState(false);

  return (
    <section
      id="ai-technology"
      className="border-t border-[#E6E9E2] bg-[#DFEAE0] py-20 lg:py-24"
    >
      <Container>
        <div className="grid items-start gap-10 lg:grid-cols-12">
          {/* Left Sticky Asymmetric Visual & Governance Principles */}
          <div className="space-y-6 lg:sticky lg:top-24 lg:col-span-5">
            <ScrollReveal>
              <SectionHeading
                eyebrow="Smart Technology"
                title="Intelligence Built for Public Trust"
                description="Practical language and spatial tools help municipal teams understand neighborhood issues faster, detect recurring patterns, and coordinate responses under human oversight."
              />
            </ScrollReveal>

            <ScrollReveal delay={0.1}>
              <div className="overflow-hidden rounded-3xl border border-[#123B32]/15 bg-[#123B32] text-white shadow-xl">
                <div className="relative aspect-[16/10] w-full overflow-hidden">
                  {!prefersReducedMotion && !videoFailed ? (
                    <video
                      autoPlay
                      muted
                      loop
                      playsInline
                      poster={aiPosterImg}
                      onError={() => setVideoFailed(true)}
                      className="h-full w-full object-cover opacity-75"
                    >
                      <source src={aiOpsVideo} type="video/mp4" />
                    </video>
                  ) : (
                    <img
                      src={aiPosterImg}
                      alt="Smart city governance coordination"
                      className="h-full w-full object-cover opacity-75"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#123B32] via-[#123B32]/30 to-transparent" />
                  <div className="absolute bottom-4 left-5 flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 backdrop-blur-md">
                    <Brain className="h-3.5 w-3.5 text-[#C9E76A]" aria-hidden="true" />
                    <span className="text-[11px] font-semibold tracking-wide text-white">
                      Human-Supervised Assistance
                    </span>
                  </div>
                </div>

                <div className="space-y-3 p-6">
                  <h3 className="font-display text-lg font-bold text-white">
                    Assistive Intelligence. Human Accountability.
                  </h3>
                  <ul className="space-y-2.5 text-xs leading-relaxed text-[#DFEAE0]">
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#C9E76A]" />
                      <span>
                        Category routing directs each report to the responsible service department, supported by advisory AI text insights.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#C9E76A]" />
                      <span>
                        Potential duplicate matches always undergo authorized staff review with incident-date checks and are never merged automatically.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#C9E76A]" />
                      <span>
                        Neighborhood hotspot mapping uses anonymized coordinates and never exposes citizens’ names or personal contact details.
                      </span>
                    </li>
                  </ul>
                </div>
              </div>
            </ScrollReveal>
          </div>

          {/* Right Capability Split Index */}
          <div className="space-y-3.5 lg:col-span-7">
            {CAPABILITIES.map((cap, idx) => {
              const Icon = cap.icon;
              return (
                <ScrollReveal key={cap.id} delay={idx * 0.04} y={20}>
                  <div className="group flex flex-col gap-4 rounded-2xl border border-white/80 bg-white/84 p-5 shadow-[0_8px_24px_-6px_rgba(18,59,50,0.08)] ring-1 ring-[#123B32]/[0.07] backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/95 hover:ring-[#16866A]/35 hover:shadow-[0_12px_30px_-8px_rgba(18,59,50,0.13)] sm:flex-row sm:items-start">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#123B32]/12 bg-[#F7F6F0] text-[#123B32] transition-colors group-hover:bg-[#123B32] group-hover:text-[#C9E76A]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-display text-base font-bold text-[#18241F] sm:text-lg">
                          {cap.title}
                        </h3>
                        <StatusBadge
                          label={cap.badge}
                          tone={cap.tone}
                        />
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#5C665F] sm:text-sm">
                        {cap.description}
                      </p>
                    </div>
                  </div>
                </ScrollReveal>
              );
            })}
          </div>
        </div>
      </Container>
    </section>
  );
}
