import heroVideoOriginal from '@/assets/videos/civic-hero.mp4';
import heroVideoModern from '@/assets/videos/civic-hero-modern.mp4';
import heroVideo1080p from '@/assets/videos/civic-hero-1080p.mp4';

export type HeroVideoKey = 'latest_1080p' | 'modern' | 'original';

/**
 * All preserved homepage hero background video options.
 * Change `ACTIVE_HERO_VIDEO_KEY` below to switch between videos at any time.
 */
export const HERO_VIDEO_SOURCES: Record<
  HeroVideoKey,
  { src: string; label: string; description: string }
> = {
  latest_1080p: {
    src: heroVideo1080p,
    label: 'CivicAI Hero 1080p (Active)',
    description: 'Latest uploaded 1080p urban infrastructure video.',
  },
  modern: {
    src: heroVideoModern,
    label: 'Modern Urban Infrastructure (Preserved)',
    description: 'Second uploaded urban infrastructure loop.',
  },
  original: {
    src: heroVideoOriginal,
    label: 'Original City Skyline (Preserved)',
    description: 'Original CivicAI skyline hero video.',
  },
};

export const ACTIVE_HERO_VIDEO_KEY: HeroVideoKey = 'latest_1080p';

export function getActiveHeroVideo(): string {
  return HERO_VIDEO_SOURCES[ACTIVE_HERO_VIDEO_KEY].src;
}
