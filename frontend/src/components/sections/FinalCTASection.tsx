import { ArrowRight, FilePlus2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import heroCityPoster from '@/assets/images/hero-city.jpg';
import { ScrollReveal } from '@/components/animations';
import { Button, Container } from '@/components/common';

export function FinalCTASection() {
  return (
    <section className="relative overflow-hidden bg-[#123B32] py-20 text-white lg:py-24">
      <img
        src={heroCityPoster}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-cover opacity-18"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-br from-[#0D2B24]/94 via-[#123B32]/90 to-[#16866A]/65"
      />

      <Container className="relative z-10">
        <ScrollReveal>
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1 text-[11px] font-bold uppercase tracking-[0.22em] text-[#C9E76A]">
              Take Action Today
            </span>

            <h2 className="mt-5 font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-[3.25rem] lg:leading-[1.08]">
              Your Voice Can Make{' '}
              <span className="text-[#C9E76A]">Your City Better.</span>
            </h2>

            <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-[#DFEAE0] sm:text-lg">
              See an issue? Report it. Follow its progress. Be part of a better city.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Link to="/citizen/complaints/new">
                <Button
                  variant="champagne"
                  size="lg"
                  leftIcon={<FilePlus2 className="h-4 w-4" />}
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Submit a Complaint
                </Button>
              </Link>
              <Link to="/register">
                <Button
                  variant="outline"
                  size="lg"
                  className="border-white/30 bg-white/10 text-white hover:border-[#C9E76A] hover:bg-white/18 hover:text-[#C9E76A]"
                >
                  Create Citizen Account
                </Button>
              </Link>
            </div>
          </div>
        </ScrollReveal>
      </Container>
    </section>
  );
}
