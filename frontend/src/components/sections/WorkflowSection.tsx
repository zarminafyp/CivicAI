import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Brain,
  Building2,
  CheckCircle2,
  FilePlus2,
  MapPin,
  UserCheck,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import infraPoster from '@/assets/images/category-infrastructure.jpg';
import infraVideo from '@/assets/videos/civic-infra.mp4';
import { ScrollReveal } from '@/components/animations';
import { Button, Container, SectionHeading, StatusBadge } from '@/components/common';

const WORKFLOW_STAGES = [
  {
    step: '01',
    title: 'Report an Issue',
    icon: FilePlus2,
    summary:
      'Describe the civic problem in English, Urdu, or Roman Urdu. Citizens never have to navigate complex internal directories.',
  },
  {
    step: '02',
    title: 'Share Location & Evidence',
    icon: MapPin,
    summary:
      'Drop an exact pin on the interactive map and upload up to five photographs so field personnel see real site conditions.',
  },
  {
    step: '03',
    title: 'AI Analyses the Complaint',
    icon: Brain,
    summary:
      'CivicAI analyses complaint text, identifies the issue category, and checks for nearby similar reports without deleting individual records.',
  },
  {
    step: '04',
    title: 'Responsible Department Is Identified',
    icon: Building2,
    summary:
      'Each report receives a tracking reference and is automatically matched with the responsible municipal service department.',
  },
  {
    step: '05',
    title: 'Officer Reviews & Takes Action',
    icon: UserCheck,
    summary:
      'An authorized service officer investigates the location, updates field progress, and uploads resolution evidence.',
  },
  {
    step: '06',
    title: 'Track the Resolution',
    icon: CheckCircle2,
    summary:
      'Citizens monitor verified progress milestones, inspect resolution proof photographs, and submit post-resolution feedback.',
  },
] as const;

export function WorkflowSection() {
  const prefersReducedMotion = useReducedMotion();
  const [activeIdx, setActiveIdx] = useState(0);
  const [videoFailed, setVideoFailed] = useState(false);

  const activeStage = WORKFLOW_STAGES[activeIdx];
  const progressPercent = ((activeIdx + 1) / WORKFLOW_STAGES.length) * 100;

  return (
    <section id="how-it-works" className="border-t border-[#E6E9E2] bg-white py-20 lg:py-24">
      <Container>
        <ScrollReveal>
          <SectionHeading
            eyebrow="How CivicAI Works"
            title="Six Connected Stages From Voice to Resolution"
            description="Follow how an everyday report flows smoothly from citizen intake to verified service completion."
          />
        </ScrollReveal>

        {/* Desktop Horizontal Connected Storytelling Rail */}
        <div className="mt-10 hidden lg:block">
          <div className="relative mb-6 px-4">
            <div className="h-1 w-full rounded-full bg-[#E6E9E2]" />
            <motion.div
              className="absolute top-0 left-4 h-1 rounded-full bg-gradient-to-r from-[#123B32] to-[#16866A]"
              initial={false}
              animate={{ width: `calc(${progressPercent}% - 2rem)` }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>

          <div className="grid grid-cols-6 gap-3">
            {WORKFLOW_STAGES.map((stage, idx) => {
              const Icon = stage.icon;
              const isActive = idx === activeIdx;
              const isReached = idx <= activeIdx;
              return (
                <button
                  key={stage.step}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  className={`group cursor-pointer rounded-2xl border p-4 text-left backdrop-blur-sm transition-all duration-200 hover:-translate-y-0.5 ${
                    isActive
                      ? 'border-[#123B32] bg-[#123B32]/95 text-white shadow-[0_12px_28px_-8px_rgba(18,59,50,0.32)]'
                      : isReached
                        ? 'border-[#16866A]/35 bg-[#DFEAE0]/78 text-[#18241F]'
                        : 'border-white/80 bg-white/82 text-[#18241F] ring-1 ring-[#123B32]/[0.06] hover:border-[#16866A]/45 hover:bg-[#DFEAE0]/45'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`font-mono text-xs font-bold ${
                        isActive ? 'text-[#C9E76A]' : 'text-[#16866A]'
                      }`}
                    >
                      {stage.step}
                    </span>
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                        isActive
                          ? 'bg-white/15 text-[#C9E76A]'
                          : 'bg-white text-[#123B32] shadow-2xs'
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-[13px] font-bold leading-snug">
                    {stage.title}
                  </h3>
                </button>
              );
            })}
          </div>
        </div>

        {/* Mobile / Tablet Vertical Timeline */}
        <div className="relative mt-8 space-y-3 border-l-2 border-[#DFEAE0] pl-5 lg:hidden">
          {WORKFLOW_STAGES.map((stage, idx) => {
            const Icon = stage.icon;
            const isActive = idx === activeIdx;
            return (
              <button
                key={stage.step}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`relative w-full cursor-pointer rounded-2xl border p-4 text-left transition-all ${
                  isActive
                    ? 'border-[#123B32] bg-[#123B32] text-white shadow-md'
                    : 'border-[#E6E9E2] bg-[#F7F6F0] text-[#18241F]'
                }`}
              >
                <span
                  className={`absolute top-5 -left-[27px] h-3 w-3 rounded-full ring-4 ring-white ${
                    isActive ? 'bg-[#C9E76A]' : 'bg-[#16866A]'
                  }`}
                  aria-hidden="true"
                />
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`font-mono text-xs font-bold ${
                        isActive ? 'text-[#C9E76A]' : 'text-[#16866A]'
                      }`}
                    >
                      {stage.step}
                    </span>
                    <span className="font-display text-sm font-bold">{stage.title}</span>
                  </div>
                  <Icon
                    className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#C9E76A]' : 'text-[#123B32]'}`}
                    aria-hidden="true"
                  />
                </div>
                {isActive && (
                  <p className="mt-2 text-xs leading-relaxed text-[#DFEAE0]">{stage.summary}</p>
                )}
              </button>
            );
          })}
        </div>

        {/* Spotlight Detail Panel + Ambient Infrastructure Video */}
        <div className="mt-8 grid items-stretch gap-6 lg:grid-cols-12">
          <div className="flex flex-col justify-between rounded-3xl border border-[#E6E9E2] bg-[#F7F6F0] p-6 sm:p-8 lg:col-span-7">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeStage.step}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.25 }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge label={`Stage ${activeStage.step} of 06`} tone="champagne" />
                  <span className="text-xs font-semibold text-[#16866A]">
                    Verified Lifecycle Step
                  </span>
                </div>
                <h3 className="mt-4 font-display text-2xl font-extrabold text-[#18241F]">
                  {activeStage.step} — {activeStage.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#5C665F] sm:text-base">
                  {activeStage.summary}
                </p>
              </motion.div>
            </AnimatePresence>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#E6E9E2] pt-5">
              <div className="flex items-center gap-2">
                {WORKFLOW_STAGES.map((st, idx) => (
                  <button
                    key={st.step}
                    type="button"
                    aria-label={`Select stage ${st.step}`}
                    onClick={() => setActiveIdx(idx)}
                    className={`h-2 cursor-pointer rounded-full transition-all ${
                      idx === activeIdx
                        ? 'w-8 bg-[#123B32]'
                        : 'w-2 bg-[#C4CFC6] hover:bg-[#16866A]'
                    }`}
                  />
                ))}
              </div>
              <Link to="/citizen/complaints/new">
                <Button variant="primary" size="md" rightIcon={<ArrowRight className="h-4 w-4" />}>
                  Submit a Complaint
                </Button>
              </Link>
            </div>
          </div>

          <div className="relative min-h-[250px] overflow-hidden rounded-3xl border border-[#E6E9E2] bg-[#123B32] shadow-md lg:col-span-5">
            {!prefersReducedMotion && !videoFailed ? (
              <video
                autoPlay
                muted
                loop
                playsInline
                poster={infraPoster}
                onError={() => setVideoFailed(true)}
                className="h-full w-full object-cover opacity-80"
              >
                <source src={infraVideo} type="video/mp4" />
              </video>
            ) : (
              <img
                src={infraPoster}
                alt="Municipal field response operations"
                className="h-full w-full object-cover opacity-80"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#123B32]/85 via-transparent to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-6 text-white">
              <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#C9E76A]">
                Accountable Operations
              </span>
              <p className="mt-1.5 text-sm leading-relaxed text-[#DFEAE0]">
                Every status change and resolution record stays linked to the citizen’s tracking reference.
              </p>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
