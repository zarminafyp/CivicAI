import {
  ArrowRight,
  Building2,
  CheckCircle2,
  FileText,
  MapPin,
  MessageSquareHeart,
  SearchCheck,
  UserCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import infraPoster from '@/assets/images/category-infrastructure.jpg';
import infraVideo from '@/assets/videos/civic-infra.mp4';
import { FadeIn } from '@/components/animations';
import {
  Button,
  Container,
  FaqAccordion,
  SectionHeading,
  StatusBadge,
} from '@/components/common';

const JOURNEY_STAGES = [
  {
    number: '01',
    title: 'Report an Issue',
    label: 'Citizen Intake',
    tone: 'success' as const,
    icon: FileText,
    summary:
      'Describe the civic problem (in English, Urdu, or Roman Urdu) and select an issue category if prompted. You do not select a department — CivicAI handles department routing automatically.',
  },
  {
    number: '02',
    title: 'Provide Location and Evidence',
    label: 'Map & Photos',
    tone: 'accent' as const,
    icon: MapPin,
    summary:
      'Pin the exact affected street or landmark on the interactive map and upload up to 5 site photographs so service teams have clear context before visiting.',
  },
  {
    number: '03',
    title: 'Complaint Is Analysed',
    label: 'Intelligent Analysis',
    tone: 'success' as const,
    icon: SearchCheck,
    summary:
      'CivicAI analyses incoming details, checks for potentially similar neighborhood reports, and determines issue routing without removing individual citizen reports.',
  },
  {
    number: '04',
    title: 'Responsible Service Team Is Identified',
    label: 'Intelligent Routing',
    tone: 'champagne' as const,
    icon: Building2,
    summary:
      'Your complaint receives a personal tracking reference and is routed to the responsible public service department for officer review.',
  },
  {
    number: '05',
    title: 'Officer Takes Action',
    label: 'Field Inspection',
    tone: 'accent' as const,
    icon: UserCheck,
    summary:
      'An assigned service officer reviews your details and photographs, updates operational progress, and completes on-site repair or cleanup.',
  },
  {
    number: '06',
    title: 'Track the Resolution',
    label: 'Closure & Feedback',
    tone: 'success' as const,
    icon: CheckCircle2,
    summary:
      'Follow every status milestone using your tracking ID, inspect uploaded resolution evidence, submit a 1–5 star rating, or reopen the case if unresolved.',
  },
] as const;

const PROCESS_FAQS = [
  {
    question: 'What happens if two people report similar issues in the same area?',
    answer:
      'Duplicate-detection assistance compares location, description, and incident dates to highlight possible overlaps for municipal staff. Reports on different days are preserved, and staff always verify manually before linking cases.',
  },
  {
    question: 'How do I know when my complaint has actually been resolved?',
    answer:
      'Each resolved complaint includes official completion notes and can include post-work resolution photographs visible inside your Citizen tracking view, along with an option to rate the outcome or reopen if needed.',
  },
];

export function HowItWorksPage() {
  return (
    <div className="bg-civic-bg text-civic-text">
      <section className="relative overflow-hidden border-b border-civic-border pt-28 pb-16 sm:pt-32">
        <div aria-hidden="true" className="absolute inset-0">
          <video
            autoPlay
            muted
            loop
            playsInline
            poster={infraPoster}
            className="h-full w-full object-cover opacity-[0.14]"
          >
            <source src={infraVideo} type="video/mp4" />
          </video>
          <div className="bg-civic-grid absolute inset-0 opacity-70" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#F7F6F0] via-[#F7F6F0]/92 to-[#DFEAE0]/88" />
        </div>
        <Container className="relative z-10">
          <FadeIn>
            <StatusBadge label="How CivicAI Works" tone="copper" />
            <h1 className="mt-4 max-w-2xl font-display text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-[2.75rem]">
              From Citizen Report to Verified Resolution
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-civic-muted sm:text-base">
              Follow the six-step process that connects neighborhood reports with municipal departments, responsible field officers, and transparent public tracking.
            </p>
          </FadeIn>
        </Container>
      </section>

      <section className="bg-civic-bg-secondary py-16">
        <Container>
          <SectionHeading
            eyebrow="Step-by-Step Journey"
            title="Six Stages of Accountable Resolution"
            className="mb-8"
          />

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {JOURNEY_STAGES.map((stage) => {
              const Icon = stage.icon;
              return (
                <div key={stage.number} className="rounded-2xl border border-civic-border bg-civic-card p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-civic-copper-light">
                      STEP {stage.number}
                    </span>
                    <StatusBadge label={stage.label} tone={stage.tone} />
                  </div>
                  <div className="mt-3 flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-civic-border bg-civic-surface text-civic-sage">
                      <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                    </span>
                    <h2 className="font-display text-base font-bold text-civic-text">{stage.title}</h2>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-civic-muted sm:text-sm">
                    {stage.summary}
                  </p>
                </div>
              );
            })}
          </div>
        </Container>
      </section>

      <section className="border-t border-civic-border bg-civic-bg py-16">
        <Container size="narrow">
          <SectionHeading
            eyebrow="Citizen Guide"
            title="Common Process Questions"
            align="center"
            className="mb-8"
          />
          <FaqAccordion items={PROCESS_FAQS} />

          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link to="/citizen/complaints/new">
              <Button variant="primary" size="lg" rightIcon={<ArrowRight className="h-4 w-4" />}>
                Submit a Complaint
              </Button>
            </Link>
            <Link to="/citizen/track">
              <Button variant="outline" size="lg" leftIcon={<MessageSquareHeart className="h-4 w-4" />}>
                Track Existing Complaint
              </Button>
            </Link>
          </div>
        </Container>
      </section>
    </div>
  );
}
