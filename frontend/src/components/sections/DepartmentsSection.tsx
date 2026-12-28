import {
  ArrowRight,
  Brain,
  Building2,
  Droplets,
  HelpCircle,
  LampFloor,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCheck,
  Waves,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import infraPoster from '@/assets/images/category-infrastructure.jpg';
import demoPoster from '@/assets/images/civic-demo-poster.jpg';
import introPoster from '@/assets/images/civic-intro.jpg';
import heroCityPoster from '@/assets/images/hero-city.jpg';
import { ScrollReveal } from '@/components/animations';
import { Button, Container, SectionHeading, StatusBadge } from '@/components/common';

interface CivicServiceShowcase {
  id: string;
  name: string;
  subtitle: string;
  icon: typeof Building2;
  image: string;
  example: string;
  description: string;
}

const SERVICE_CATEGORIES: CivicServiceShowcase[] = [
  {
    id: 'roads',
    name: 'Road Issues',
    subtitle: 'Road Infrastructure Issues',
    icon: Building2,
    image: infraPoster,
    description:
      'Report deep potholes, broken road surfaces, collapsed pavement edges, and damaged intersections affecting daily travel.',
    example: 'Large pothole causing lane slowdown near market',
  },
  {
    id: 'garbage',
    name: 'Garbage & Waste',
    subtitle: 'Garbage & Waste Management',
    icon: Trash2,
    image: introPoster,
    description:
      'Flag overflowing community waste containers, missed collection stops, and roadside refuse accumulation.',
    example: 'Uncollected neighborhood garbage pileup along corner',
  },
  {
    id: 'water',
    name: 'Water Problems',
    subtitle: 'Water Supply Issues',
    icon: Droplets,
    image: heroCityPoster,
    description:
      'Notify authorities of burst water mains, leaking valve chambers, or recurring supply pressure disruptions.',
    example: 'Clean water pipeline leak flooding pedestrian crossing',
  },
  {
    id: 'sewerage',
    name: 'Sewerage Issues',
    subtitle: 'Sewerage & Drainage Issues',
    icon: Waves,
    image: demoPoster,
    description:
      'Report blocked sewer lines, overflowing manholes, and choked stormwater drains before flooding spreads.',
    example: 'Overflowing manhole near neighborhood school gate',
  },
  {
    id: 'streetlights',
    name: 'Streetlight Problems',
    subtitle: 'Streetlight & Lighting Issues',
    icon: LampFloor,
    image: heroCityPoster,
    description:
      'Highlight non-functioning LED poles, dark residential corridors, and physically tilted lighting fixtures.',
    example: 'Five consecutive streetlights out on residential avenue',
  },
  {
    id: 'electricity',
    name: 'Electricity Issues',
    subtitle: 'Electrical Infrastructure Issues',
    icon: Zap,
    image: infraPoster,
    description:
      'Report exposed roadside junction boxes, hazardous low-hanging distribution cables, and sparking pole feeders.',
    example: 'Open sidewalk electrical box posing safety risk',
  },
  {
    id: 'public-safety',
    name: 'Public Safety',
    subtitle: 'Public Safety Hazards',
    icon: ShieldAlert,
    image: demoPoster,
    description:
      'Alert teams to unmarked road excavations, broken bridge guardrails, and damaged pedestrian barriers.',
    example: 'Missing safety barrier along busy overpass walkway',
  },
  {
    id: 'other',
    name: 'Other Civic Issues',
    subtitle: 'General Community Upkeep',
    icon: HelpCircle,
    image: introPoster,
    description:
      'Submit concerns about public parks, civic seating, signage obstruction, and general neighborhood maintenance.',
    example: 'Damaged benches and lighting in public park',
  },
];

const ROUTING_FLOW = [
  { step: '01', label: 'Citizen Reports Issue', icon: Sparkles },
  { step: '02', label: 'AI Analyses Complaint', icon: Brain },
  { step: '03', label: 'Responsible Department Identified', icon: Building2 },
  { step: '04', label: 'Officer Reviews Complaint', icon: UserCheck },
] as const;

export function DepartmentsSection() {
  const [selectedId, setSelectedId] = useState<string>(SERVICE_CATEGORIES[0].id);
  const activeService =
    SERVICE_CATEGORIES.find((item) => item.id === selectedId) ?? SERVICE_CATEGORIES[0];
  const ActiveIcon = activeService.icon;

  return (
    <section id="services" className="border-t border-[#E6E9E2] bg-[#F7F6F0] py-20 lg:py-24">
      <Container>
        <ScrollReveal>
          <SectionHeading
            eyebrow="Civic Services"
            title="Issue Categories Citizens Can Report"
            description="Select any category below to preview what can be reported. Citizens never have to pick a government department — CivicAI identifies the responsible team automatically."
            rightSlot={<StatusBadge label="8 Service Categories" tone="champagne" />}
          />
        </ScrollReveal>

        {/* Image-Led Editorial Interactive Showcase */}
        <div className="mt-10 grid items-stretch gap-8 lg:grid-cols-12">
          {/* Left Interactive Category List */}
          <div className="grid gap-2.5 sm:grid-cols-2 lg:col-span-7">
            {SERVICE_CATEGORIES.map((service, idx) => {
              const Icon = service.icon;
              const isSelected = service.id === selectedId;
              return (
                <button
                  key={service.id}
                  type="button"
                  onClick={() => setSelectedId(service.id)}
                  className={`group flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-4 text-left transition-all ${
                    isSelected
                      ? 'border-[#123B32] bg-[#123B32] text-white shadow-md'
                      : 'border-[#E6E9E2] bg-white text-[#18241F] hover:border-[#16866A]/45 hover:bg-[#DFEAE0]/45'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                        isSelected
                          ? 'bg-white/14 text-[#C9E76A]'
                          : 'bg-[#DFEAE0] text-[#123B32] group-hover:bg-[#123B32] group-hover:text-[#C9E76A]'
                      }`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <span
                        className={`font-mono text-[10px] font-bold ${
                          isSelected ? 'text-[#C9E76A]' : 'text-[#747D76]'
                        }`}
                      >
                        0{idx + 1}
                      </span>
                      <h3 className="truncate font-display text-sm font-bold sm:text-base">
                        {service.name}
                      </h3>
                    </div>
                  </div>
                  <ArrowRight
                    className={`h-4 w-4 shrink-0 transition-transform ${
                      isSelected
                        ? 'translate-x-0.5 text-[#C9E76A]'
                        : 'text-[#747D76] group-hover:translate-x-0.5 group-hover:text-[#123B32]'
                    }`}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>

          {/* Right Image-Led Preview Composition */}
          <div className="group flex flex-col justify-between overflow-hidden rounded-3xl border border-[#E6E9E2] bg-white shadow-md lg:col-span-5">
            <div className="relative aspect-[16/10] w-full overflow-hidden">
              <img
                src={activeService.image}
                alt={`${activeService.name} urban illustration`}
                className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#123B32]/85 via-[#123B32]/20 to-transparent" />
              <div className="absolute bottom-4 left-5 flex items-center gap-3 text-white">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#C9E76A] text-[#123B32] shadow-sm">
                  <ActiveIcon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#C9E76A]">
                    {activeService.subtitle}
                  </p>
                  <h3 className="font-display text-xl font-extrabold">{activeService.name}</h3>
                </div>
              </div>
            </div>

            <div className="flex flex-1 flex-col justify-between space-y-4 p-6">
              <div>
                <p className="text-sm leading-relaxed text-[#5C665F]">
                  {activeService.description}
                </p>
                <div className="mt-4 rounded-xl border border-[#E6E9E2] bg-[#F7F6F0] p-3.5 text-xs">
                  <span className="font-bold uppercase tracking-wider text-[#16866A]">
                    Typical Report Example
                  </span>
                  <p className="mt-1 font-medium text-[#18241F]">{activeService.example}</p>
                </div>
              </div>

              <Link to="/citizen/complaints/new">
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Report an Issue
                </Button>
              </Link>
            </div>
          </div>
        </div>

        {/* Intelligent Department Routing Visual Explanation */}
        <div className="mt-10 rounded-3xl border border-[#123B32]/12 bg-[#DFEAE0] p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-2xl">
              <StatusBadge label="Automatic Service Routing" tone="champagne" />
              <h3 className="mt-3 font-display text-xl font-extrabold text-[#18241F] sm:text-2xl">
                Intelligent Department Routing
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#5C665F]">
                Simply report your civic issue. CivicAI analyses the complaint and identifies the appropriate public service department, helping your report reach the responsible team.
              </p>
            </div>
            <Link to="/citizen/complaints/new">
              <Button variant="primary" rightIcon={<ArrowRight className="h-4 w-4" />}>
                Report an Issue
              </Button>
            </Link>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {ROUTING_FLOW.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="flex items-center gap-3 rounded-2xl border border-[#E6E9E2] bg-white p-4 shadow-xs"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#123B32] text-[#C9E76A]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <span className="font-mono text-[10px] font-bold text-[#16866A]">
                      STEP {item.step}
                    </span>
                    <p className="font-display text-xs font-bold leading-snug text-[#18241F] sm:text-sm">
                      {item.label}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Container>
    </section>
  );
}
