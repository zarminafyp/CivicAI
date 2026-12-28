import { motion, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';
import {
  ArrowRight,
  ChevronDown,
  FilePlus2,
  Languages,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { type MouseEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import heroCityPoster from '@/assets/images/hero-city.jpg';
import { getActiveHeroVideo } from '@/config/heroMedia';
import { HeroNetworkCanvas } from '@/components/animations';
import { Button, Container } from '@/components/common';

export function HeroSection() {
  const prefersReducedMotion = useReducedMotion();
  const [videoFailed, setVideoFailed] = useState(false);
  const heroCityVideo = getActiveHeroVideo();

  const mouseOffsetX = useMotionValue(0);
  const mouseOffsetY = useMotionValue(0);
  const springX = useSpring(mouseOffsetX, { stiffness: 90, damping: 24 });
  const springY = useSpring(mouseOffsetY, { stiffness: 90, damping: 24 });

  const handleHeroMouseMove = (e: MouseEvent<HTMLElement>) => {
    if (prefersReducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    mouseOffsetX.set(nx * -12);
    mouseOffsetY.set(ny * -8);
  };

  return (
    <section
      id="hero"
      onMouseMove={handleHeroMouseMove}
      className="relative flex min-h-[90vh] flex-col justify-between overflow-hidden bg-[#123B32] pt-28 pb-14 text-white lg:min-h-screen lg:pt-32 lg:pb-12"
    >
      {/* Full-Bleed Background Video with Light Balanced Forest Tint */}
      <motion.div
        aria-hidden="true"
        style={prefersReducedMotion ? undefined : { x: springX, y: springY, scale: 1.03 }}
        className="absolute inset-0 overflow-hidden"
      >
        {!prefersReducedMotion && !videoFailed ? (
          <video
            key={heroCityVideo}
            autoPlay
            muted
            loop
            playsInline
            poster={heroCityPoster}
            onError={() => setVideoFailed(true)}
            className="h-full w-full object-cover opacity-95 blur-[0.75px]"
          >
            <source src={heroCityVideo} type="video/mp4" />
          </video>
        ) : (
          <img
            src={heroCityPoster}
            alt=""
            className="h-full w-full object-cover opacity-90 blur-[0.75px]"
          />
        )}

        {/* Minimal natural forest-green contrast scrim keeping the video clear and legible */}
        <div className="absolute inset-0 bg-[#0B2620]/38" />
        <HeroNetworkCanvas density={28} className="opacity-70" />
      </motion.div>

      <Container className="relative z-10 my-auto">
        <div className="mx-auto flex max-w-4xl flex-col items-center text-center">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="inline-flex items-center gap-2.5"
          >
            <span className="h-2 w-2 rounded-full bg-[#C9E76A]" aria-hidden="true" />
            <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#C9E76A] sm:text-xs">
              Smarter Cities. Better Communities.
            </span>
          </motion.div>

          <motion.h1
            initial={prefersReducedMotion ? false : { opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="mt-6 max-w-4xl font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-[4.25rem] lg:leading-[1.06]"
          >
            Building Better Cities{' '}
            <span className="block sm:inline">
              Starts With <span className="text-[#C9E76A]">Being Heard.</span>
            </span>
          </motion.h1>

          <motion.p
            initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="mt-6 max-w-2xl text-base leading-relaxed text-[#DFEAE0] sm:text-lg lg:text-xl"
          >
            CivicAI transforms everyday civic complaints into intelligent, trackable action —
            connecting citizens, technology and responsible service teams.
          </motion.p>

          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.24 }}
            className="mt-9 flex flex-wrap items-center justify-center gap-4"
          >
            <Link to="/citizen/complaints/new">
              <Button variant="champagne" size="lg" leftIcon={<FilePlus2 className="h-4 w-4" />}>
                Report an Issue
              </Button>
            </Link>
            <button
              type="button"
              onClick={() =>
                document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' })
              }
              className="inline-flex h-11.5 cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/60 bg-transparent px-5.5 text-sm font-semibold tracking-tight text-white transition-all duration-200 hover:-translate-y-[1px] hover:border-[#C9E76A] hover:bg-white/10 hover:text-[#C9E76A] focus-visible:ring-2 focus-visible:ring-[#C9E76A]/60 focus-visible:outline-none active:scale-[0.98] sm:text-[15px]"
            >
              <span>Discover How It Works</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </motion.div>

          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.32 }}
            className="mt-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 border-t border-white/20 pt-6 text-xs font-medium text-[#DFEAE0] sm:text-sm"
          >
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#C9E76A]" aria-hidden="true" />
              Automatic Service Routing
            </span>
            <span className="inline-flex items-center gap-2">
              <Languages className="h-4 w-4 text-[#C9E76A]" aria-hidden="true" />
              English, Urdu &amp; Roman Urdu
            </span>
            <span className="inline-flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#C9E76A]" aria-hidden="true" />
              Interactive Location Pinning
            </span>
          </motion.div>
        </div>
      </Container>

      {/* Bottom Scroll Cue */}
      <Container className="relative z-10 mt-6 mb-10 flex flex-col items-center justify-center gap-2 pt-2 sm:mt-10 sm:mb-0">
        <button
          type="button"
          onClick={() =>
            document.getElementById('brand-statement')?.scrollIntoView({ behavior: 'smooth' })
          }
          aria-label="Scroll to explore CivicAI"
          className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold tracking-wide text-[#DFEAE0] transition-colors hover:text-[#C9E76A]"
        >
          <span>Scroll to Explore</span>
          <ChevronDown className="h-4 w-4 animate-bounce text-[#C9E76A]" />
        </button>
      </Container>
    </section>
  );
}
