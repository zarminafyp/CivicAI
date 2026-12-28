import { AIIntelligenceSection } from '@/components/ai';
import { MarqueeStrip, ScrollReveal } from '@/components/animations';
import { Container, SectionHeading } from '@/components/common';
import { FaqAccordion } from '@/components/common/FaqAccordion';
import {
  DepartmentsSection,
  ExploreDashboardsSection,
  FinalCTASection,
  HeroSection,
  ImpactSection,
  JourneyPreviewSection,
  WorkflowSection,
} from '@/components/sections';

const TICKER_ITEMS = [
  'Easy Complaint Submission',
  'Automatic Department Routing',
  'Transparent Status Tracking',
  'Location-Based Issue Mapping',
  'Multilingual Citizen Support',
  'Better Public Accountability',
];

const HOME_FAQS = [
  {
    question: 'Do citizens need an account to submit or track a complaint?',
    answer:
      'Yes. Creating a Citizen account takes only a minute and keeps your complaints, uploaded photos, tracking IDs, progress alerts, and service feedback securely connected to you.',
  },
  {
    question: 'Do I need to select a government department when reporting an issue?',
    answer:
      'No. Citizens never choose departments manually. Simply describe the civic issue, choose the issue category if prompted, and attach location and photos — CivicAI identifies the responsible service department automatically.',
  },
  {
    question: 'What languages can I use when describing a civic problem?',
    answer:
      'You can write your complaint in English, Urdu, or Roman Urdu. Intelligent intake tools help understand descriptions across all three styles.',
  },
  {
    question: 'What types of photos can I attach to a report?',
    answer:
      'You may upload up to 5 clear site photographs (JPG, JPEG, PNG, or WEBP formats, up to 5 MB per photo) to help field officers assess the issue.',
  },
];

export function HomePage() {
  return (
    <div className="bg-[#F7F6F0] text-[#18241F]">
      <HeroSection />
      <MarqueeStrip items={TICKER_ITEMS} />
      <ExploreDashboardsSection />
      <WorkflowSection />
      <AIIntelligenceSection />
      <DepartmentsSection />
      <ImpactSection />
      <JourneyPreviewSection />

      <section id="faq" className="border-t border-[#E6E9E2] bg-[#F7F6F0] py-20">
        <Container size="narrow">
          <ScrollReveal>
            <SectionHeading
              eyebrow="Frequently Asked Questions"
              title="Clear Answers for Citizens"
              align="center"
              className="mb-8"
            />
          </ScrollReveal>
          <FaqAccordion items={HOME_FAQS} />
        </Container>
      </section>

      <FinalCTASection />
    </div>
  );
}
