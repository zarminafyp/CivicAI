import { ArrowRight, FilePlus2, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import introPoster from '@/assets/images/civic-intro.jpg';
import introLoopVideo from '@/assets/videos/civic-intro-loop.mp4';
import { ScrollReveal } from '@/components/animations';
import { Button, Container } from '@/components/common';

export function ExploreDashboardsSection() {
  return (
    <section
      id="brand-statement"
      className="relative overflow-hidden bg-[#F7F6F0] py-20 lg:py-28"
    >
      <Container>
        <div className="grid items-center gap-12 lg:grid-cols-12">
          {/* Asymmetrical Large Editorial Statement */}
          <ScrollReveal className="lg:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#123B32]/15 bg-[#DFEAE0] px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-[#123B32]">
              <Sparkles className="h-3.5 w-3.5 text-[#16866A]" aria-hidden="true" />
              Civic Identity
            </div>

            <h2 className="mt-6 font-display text-4xl font-extrabold tracking-tight text-[#18241F] sm:text-5xl lg:text-[3.35rem] lg:leading-[1.06]">
              Your City.
              <br />
              Your Voice.
              <br />
              <span className="text-[#16866A]">A Smarter Response.</span>
            </h2>

            <p className="mt-6 max-w-md text-sm leading-relaxed text-[#5C665F] sm:text-base">
              Public issues should never vanish into unanswered hotlines. CivicAI gives every resident a direct, transparent way to report neighborhood problems — and lets intelligent workflows route each complaint to the responsible service team.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to="/citizen/complaints/new">
                <Button variant="primary" size="lg" leftIcon={<FilePlus2 className="h-4 w-4" />}>
                  Report an Issue
                </Button>
              </Link>
              <Link to="/about">
                <Button variant="outline" size="lg" rightIcon={<ArrowRight className="h-4 w-4" />}>
                  About CivicAI
                </Button>
              </Link>
            </div>
          </ScrollReveal>

          {/* Offset Visual Storytelling Composition */}
          <ScrollReveal delay={0.12} className="relative lg:col-span-7">
            <div className="relative overflow-hidden rounded-3xl border border-[#E6E9E2] bg-white shadow-xl">
              <div className="aspect-[16/10] w-full overflow-hidden">
                <video
                  autoPlay
                  muted
                  loop
                  playsInline
                  poster={introPoster}
                  className="h-full w-full object-cover transition-transform duration-700 hover:scale-105"
                >
                  <source src={introLoopVideo} type="video/mp4" />
                </video>
              </div>
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#123B32]/40 via-transparent to-transparent" />

              {/* Floating Editorial Caption Inset */}
              <div className="m-4 rounded-2xl border border-[#E6E9E2] bg-white/95 p-4 shadow-md backdrop-blur-md sm:absolute sm:right-5 sm:bottom-5 sm:left-5 sm:m-0 sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-5">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#16866A]">
                    No Department Guesswork
                  </p>
                  <p className="mt-1 font-display text-sm font-bold text-[#18241F] sm:text-base">
                    Report the civic problem once — CivicAI coordinates the right response.
                  </p>
                </div>
                <Link to="/citizen/track" className="mt-3 inline-block shrink-0 sm:mt-0">
                  <Button variant="secondary" size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" />}>
                    Track Complaint
                  </Button>
                </Link>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </Container>
    </section>
  );
}
