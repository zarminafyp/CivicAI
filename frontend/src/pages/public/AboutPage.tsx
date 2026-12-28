import {
  ArrowRight,
  Building2,
  Camera,
  CheckCircle2,
  Compass,
  CopyCheck,
  Eye,
  Gauge,
  Layers,
  MapPinned,
  ShieldCheck,
  Tags,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import civicIntroImg from '@/assets/images/civic-intro.jpg';
import heroPoster from '@/assets/images/hero-city.jpg';
import heroVideo from '@/assets/videos/civic-hero.mp4';
import { FadeIn, ScrollReveal } from '@/components/animations';
import { Button, Container, SectionHeading, StatusBadge } from '@/components/common';

const CHALLENGES = [
  {
    title: 'Fragmented Reporting Channels',
    body: 'Replaces disconnected phone hotlines with one unified digital portal where every submission receives a dedicated tracking reference.',
  },
  {
    title: 'Language & Routing Delays',
    body: 'Supports complaints written in English, Urdu, and Roman Urdu while assisting staff in matching issues with the right department.',
  },
  {
    title: 'Lack of Closure Visibility',
    body: 'Officers log status milestones and attach post-work resolution photos so citizens can verify completed repairs.',
  },
] as const;

const SMART_SUPPORT_AREAS = [
  {
    title: 'Intelligent Complaint Classification',
    body: 'Helps match citizen descriptions to the appropriate municipal service category while keeping citizen choice final.',
    icon: Tags,
  },
  {
    title: 'Duplicate Complaint Detection',
    body: 'Helps staff spot potentially repeated reports in the same neighborhood without ignoring new incidents on different days.',
    icon: CopyCheck,
  },
  {
    title: 'Geographic Issue Analysis',
    body: 'Highlights recurring street and neighborhood problem zones to support better municipal maintenance planning.',
    icon: MapPinned,
  },
  {
    title: 'Priority Assessment',
    body: 'Supports timely attention for urgent safety and infrastructure issues when priority assistance is enabled.',
    icon: Gauge,
  },
  {
    title: 'Visual Evidence Assistance',
    body: 'Assists municipal teams in reviewing uploaded site photographs when automated image support is available.',
    icon: Camera,
  },
  {
    title: 'Human Oversight & Accountability',
    body: 'Every assignment, review, and closure remains supervised by authorized municipal officers and administrators.',
    icon: CheckCircle2,
  },
] as const;

export function AboutPage() {
  return (
    <div className="bg-civic-bg text-civic-text">
      <section className="relative overflow-hidden border-b border-civic-border pt-28 pb-16 sm:pt-32 sm:pb-20">
        <div aria-hidden="true" className="absolute inset-0">
          <video
            autoPlay
            muted
            loop
            playsInline
            poster={heroPoster}
            className="h-full w-full object-cover opacity-[0.14]"
          >
            <source src={heroVideo} type="video/mp4" />
          </video>
          <div className="bg-civic-grid absolute inset-0 opacity-70" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#F7F6F0] via-[#F7F6F0]/92 to-[#DFEAE0]/88" />
        </div>
        <Container className="relative z-10">
          <FadeIn>
            <StatusBadge label="About CivicAI" tone="copper" />
            <h1 className="mt-4 max-w-2xl font-display text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-[2.75rem] lg:leading-[1.12]">
              Reimagining Municipal Care with Transparent Public Services.
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-civic-muted sm:text-base">
              CivicAI brings residents and public service departments onto one clear platform for reporting neighborhood problems, coordinating repairs, and tracking verified outcomes.
            </p>
          </FadeIn>
        </Container>
      </section>

      <section className="bg-civic-bg-secondary py-16">
        <Container>
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <ScrollReveal className="lg:col-span-6">
              <SectionHeading
                eyebrow="Project Purpose"
                title="Why CivicAI Exists"
                description="Healthy neighborhoods depend on timely maintenance across roads, waste collection, water supply, drainage, street lighting, electricity, and public safety."
              />
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-civic-border bg-civic-card p-5">
                  <Eye className="h-5 w-5 text-civic-sage" aria-hidden="true" />
                  <h3 className="mt-3 font-display text-base font-bold text-civic-text">Our Vision</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-civic-muted">
                    Responsive civic governance where every reported issue can be followed openly from submission to verified completion.
                  </p>
                </div>
                <div className="rounded-2xl border border-civic-border bg-civic-card p-5">
                  <Compass className="h-5 w-5 text-civic-copper" aria-hidden="true" />
                  <h3 className="mt-3 font-display text-base font-bold text-civic-text">Our Mission</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-civic-muted">
                    Make public issue reporting effortless for citizens while giving municipal teams structured tools to resolve problems faster.
                  </p>
                </div>
              </div>
            </ScrollReveal>

            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-2xl border border-civic-border bg-civic-card">
                <img src={civicIntroImg} alt="Civic urban infrastructure" className="aspect-[16/10] w-full object-cover opacity-80" />
              </div>
            </div>
          </div>
        </Container>
      </section>

      <section className="border-t border-civic-border bg-civic-bg py-16">
        <Container>
          <SectionHeading
            eyebrow="Service Improvements"
            title="Bridging Everyday Municipal Challenges"
          />
          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {CHALLENGES.map((item) => (
              <div key={item.title} className="rounded-2xl border border-civic-border bg-civic-card p-5">
                <Layers className="h-5 w-5 text-civic-copper" aria-hidden="true" />
                <h3 className="mt-3 font-display text-base font-bold text-civic-text">{item.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-civic-muted sm:text-sm">{item.body}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <section className="border-t border-civic-border bg-civic-bg-secondary py-16">
        <Container>
          <SectionHeading
            eyebrow="Smarter Technology"
            title="How Intelligent Tools Assist Public Services"
            description="Assistive technology helps organize incoming reports and uncover area trends while keeping human accountability at the center."
          />
          <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {SMART_SUPPORT_AREAS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="rounded-2xl border border-civic-border bg-civic-card p-5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-civic-border bg-civic-surface text-civic-sage">
                    <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-3 font-display text-base font-bold text-civic-text">{item.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-civic-muted sm:text-sm">{item.body}</p>
                </div>
              );
            })}
          </div>
          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-civic-border bg-civic-card p-6">
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-6 w-6 text-civic-sage" />
              <div>
                <p className="font-display text-base font-bold text-civic-text">Ready to submit a civic issue?</p>
                <p className="text-xs text-civic-muted">Sign in with your Citizen account or register to get started.</p>
              </div>
            </div>
            <div className="flex gap-3">
              <Link to="/citizen/complaints/new">
                <Button variant="primary" rightIcon={<ArrowRight className="h-4 w-4" />}>
                  Submit Complaint
                </Button>
              </Link>
              <Link to="/login">
                <Button variant="outline" leftIcon={<Building2 className="h-4 w-4" />}>
                  Citizen Login
                </Button>
              </Link>
            </div>
          </div>
        </Container>
      </section>
    </div>
  );
}
