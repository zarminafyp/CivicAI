import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Brain,
  Building2,
  CheckCircle2,
  FileText,
  MapPin,
  UserCheck,
} from 'lucide-react';
import { useState } from 'react';
import { ScrollReveal } from '@/components/animations';
import { Container, SectionHeading, StatusBadge } from '@/components/common';

const SAMPLE_JOURNEY = [
  {
    id: 'submitted',
    step: 'Stage 01',
    label: 'Complaint Submitted',
    statusBadge: 'Submitted (Illustrative)',
    icon: FileText,
    actor: 'Citizen Report',
    headline: 'Resident reports a broken street culvert with photo & map pin',
    detail:
      'A citizen enters a concise description, picks the Roads issue category, pins the exact corner on the map, and uploads site photos.',
    meta: 'Illustrative Case: SAMPLE-CASE-01 • Location Pinned',
  },
  {
    id: 'analyzed',
    step: 'Stage 02',
    label: 'Intelligent Analysis',
    statusBadge: 'AI Analysed (Illustrative)',
    icon: Brain,
    actor: 'Intake Analysis',
    headline: 'Complaint narrative screened and checked for nearby overlap',
    detail:
      'The platform analyses the report text, confirms the issue type, and checks whether neighboring reports describe the same street issue.',
    meta: 'Multilingual Understanding • Duplicate Check',
  },
  {
    id: 'routed',
    step: 'Stage 03',
    label: 'Service Team Identified',
    statusBadge: 'Department Assigned (Illustrative)',
    icon: Building2,
    actor: 'Automatic Routing',
    headline: 'Responsible public service unit identified automatically',
    detail:
      'Without the citizen needing to know internal structures, the complaint enters the Roads service assignment queue with a tracking reference.',
    meta: 'Automatic Department Identification • Trackable ID Issued',
  },
  {
    id: 'officer',
    step: 'Stage 04',
    label: 'Officer Review & Action',
    statusBadge: 'In Progress (Illustrative)',
    icon: UserCheck,
    actor: 'Assigned Officer',
    headline: 'Field officer inspects photos, visits site, and logs repair progress',
    detail:
      'An eligible local officer reviews the uploaded evidence and exact coordinates, acknowledges the assignment, and dispatches repair crew.',
    meta: 'Field Inspection • Status History Recorded',
  },
  {
    id: 'resolved',
    step: 'Stage 05',
    label: 'Resolution & Feedback',
    statusBadge: 'Resolved (Illustrative)',
    icon: CheckCircle2,
    actor: 'Verified Closure',
    headline: 'Completion proof uploaded and citizen confirms resolution',
    detail:
      'Post-repair notes and photographs appear on the citizen tracking page, unlocking feedback ratings or case reopening if further work is needed.',
    meta: 'Resolution Photos • Citizen Rating Verified',
  },
] as const;

export function JourneyPreviewSection() {
  const prefersReducedMotion = useReducedMotion();
  const [activeIdx, setActiveIdx] = useState(0);
  const current = SAMPLE_JOURNEY[activeIdx];
  const CurrentIcon = current.icon;

  return (
    <section
      id="journey-preview"
      className="border-t border-[#E6E9E2] bg-[#DFEAE0] py-20 lg:py-24"
    >
      <Container>
        <ScrollReveal>
          <SectionHeading
            eyebrow="Interactive Walkthrough"
            title="See How One Complaint Moves End to End"
            description="Step through this clearly labelled sample complaint journey to see how transparency works from submission to completion."
            rightSlot={
              <StatusBadge label="Illustrative Sample Walkthrough — Not Live Data" tone="champagne" />
            }
          />
        </ScrollReveal>

        <div className="mt-10 grid items-stretch gap-6 lg:grid-cols-12">
          {/* Interactive Stepper List */}
          <div className="space-y-2.5 lg:col-span-5">
            {SAMPLE_JOURNEY.map((stage, idx) => {
              const Icon = stage.icon;
              const isActive = idx === activeIdx;
              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-all ${
                    isActive
                      ? 'border-[#123B32] bg-[#123B32] text-white shadow-md'
                      : 'border-[#E6E9E2] bg-white text-[#18241F] hover:border-[#16866A]/45'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        isActive ? 'bg-white/14 text-[#C9E76A]' : 'bg-[#F7F6F0] text-[#123B32]'
                      }`}
                    >
                      <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                    </span>
                    <div>
                      <span
                        className={`block font-mono text-[10px] font-bold uppercase ${
                          isActive ? 'text-[#C9E76A]' : 'text-[#16866A]'
                        }`}
                      >
                        {stage.step}
                      </span>
                      <span className="font-display text-sm font-bold">{stage.label}</span>
                    </div>
                  </div>
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      isActive ? 'bg-[#C9E76A]' : 'bg-[#E6E9E2]'
                    }`}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>

          {/* Interactive Sample Card */}
          <div className="flex flex-col justify-between rounded-3xl border border-[#E6E9E2] bg-white p-6 shadow-md sm:p-8 lg:col-span-7">
            <AnimatePresence mode="wait">
              <motion.div
                key={current.id}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.24 }}
                className="space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E9E2] pb-4">
                  <div className="flex items-center gap-2">
                    <StatusBadge label={current.statusBadge} tone="champagne" dot />
                    <StatusBadge label={current.actor} tone="sage" />
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#747D76]">
                    SAMPLE-CASE-01
                  </span>
                </div>

                <div className="flex items-start gap-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#123B32] text-[#C9E76A]">
                    <CurrentIcon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-display text-xl font-extrabold text-[#18241F] sm:text-2xl">
                      {current.headline}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#5C665F] sm:text-base">
                      {current.detail}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 rounded-2xl border border-[#E6E9E2] bg-[#F7F6F0] px-4 py-3 text-xs font-medium text-[#18241F]">
                  <MapPin className="h-4 w-4 shrink-0 text-[#16866A]" aria-hidden="true" />
                  <span>{current.meta}</span>
                </div>
              </motion.div>
            </AnimatePresence>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6E9E2] pt-5 text-xs text-[#747D76]">
              <span>
                Step {activeIdx + 1} of {SAMPLE_JOURNEY.length} &bull; Sample Demonstration Only
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setActiveIdx((p) => (p - 1 + SAMPLE_JOURNEY.length) % SAMPLE_JOURNEY.length)}
                  className="cursor-pointer rounded-xl border border-[#E6E9E2] bg-[#F7F6F0] px-3.5 py-2 font-semibold text-[#18241F] transition-colors hover:border-[#123B32]"
                >
                  Previous Stage
                </button>
                <button
                  type="button"
                  onClick={() => setActiveIdx((p) => (p + 1) % SAMPLE_JOURNEY.length)}
                  className="cursor-pointer rounded-xl bg-[#123B32] px-3.5 py-2 font-semibold text-white transition-colors hover:bg-[#16866A]"
                >
                  Next Stage
                </button>
              </div>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
