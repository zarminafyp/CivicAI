import {
  ArrowRight,
  BarChart3,
  Building2,
  Eye,
  FilePlus2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ScrollReveal } from '@/components/animations';
import { Button, Container } from '@/components/common';

const WHY_ITEMS = [
  {
    num: '01',
    title: 'Easy Complaint Submission',
    description:
      'Report road damage, garbage buildup, water leaks, or lighting failures in minutes with photos and map pins.',
    icon: FilePlus2,
  },
  {
    num: '02',
    title: 'Intelligent Complaint Analysis',
    description:
      'Understands reports in English, Urdu, or Roman Urdu and helps highlight similar nearby complaints for review.',
    icon: Sparkles,
  },
  {
    num: '03',
    title: 'Automatic Department Routing',
    description:
      'Citizens never hunt for internal departments — CivicAI identifies the responsible public service team automatically.',
    icon: Building2,
  },
  {
    num: '04',
    title: 'Transparent Complaint Tracking',
    description:
      'Follow verified milestones from intake and officer assignment through field progress and closure.',
    icon: Eye,
  },
  {
    num: '05',
    title: 'Better Public Accountability',
    description:
      'Officers attach post-work resolution evidence while citizens confirm outcomes through ratings and reopening options.',
    icon: ShieldCheck,
  },
  {
    num: '06',
    title: 'Data-Informed Civic Decisions',
    description:
      'Spatial hotspot insights help public authorities spot recurring street issues and plan long-term infrastructure maintenance.',
    icon: BarChart3,
  },
] as const;

export function ImpactSection() {
  return (
    <section id="impact" className="border-t border-[#E6E9E2] bg-white py-20 lg:py-24">
      <Container>
        <div className="grid items-start gap-12 lg:grid-cols-12">
          {/* Expressive Editorial Statement Column */}
          <ScrollReveal className="lg:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#E6E9E2] bg-[#F7F6F0] px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-[#16866A]">
              Why CivicAI
            </div>
            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-[#18241F] sm:text-4xl lg:leading-[1.1]">
              Designed Around{' '}
              <span className="text-[#16866A]">Public Trust</span> &amp; Institutional Clarity.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-[#5C665F] sm:text-base">
              CivicAI replaces fragmented phone complaints with a calm, structured digital experience where citizens feel heard and public service teams act with measurable accountability.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/citizen/complaints/new">
                <Button variant="primary" rightIcon={<ArrowRight className="h-4 w-4" />}>
                  Submit a Complaint
                </Button>
              </Link>
              <Link to="/citizen/track">
                <Button variant="outline">Track Existing Report</Button>
              </Link>
            </div>
          </ScrollReveal>

          {/* Refined Architectural Feature List */}
          <div className="divide-y divide-[#E6E9E2] border-y border-[#E6E9E2] lg:col-span-7">
            {WHY_ITEMS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <ScrollReveal key={item.num} delay={idx * 0.04} y={16}>
                  <div className="group flex items-start gap-5 py-5 transition-colors hover:bg-[#F7F6F0]/75 sm:px-4">
                    <span className="font-mono text-xs font-bold text-[#16866A]">
                      {item.num}
                    </span>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E6E9E2] bg-[#F7F6F0] text-[#123B32] transition-colors group-hover:bg-[#123B32] group-hover:text-[#C9E76A]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-display text-base font-bold text-[#18241F] sm:text-lg">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#5C665F] sm:text-sm">
                        {item.description}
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
