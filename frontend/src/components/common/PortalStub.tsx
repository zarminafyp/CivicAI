import { ArrowLeft, Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import { FadeIn } from '@/components/animations';
import { StatusPill } from '@/components/common/StatusPill';

interface PortalStubProps {
  section: string;
  title: string;
  description: string;
  routePath: string;
}

/**
 * Minimal route placeholder used during initial project setup before feature pages are built.
 */
export function PortalStub({ section, title, description, routePath }: PortalStubProps) {
  return (
    <FadeIn>
      <section className="rounded-2xl border border-civic-border bg-civic-card p-8 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <StatusPill tone="accent">
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            {section}
          </StatusPill>
          <code className="rounded-md border border-civic-border bg-civic-surface px-2.5 py-1 font-mono text-xs text-civic-sage">
            {routePath}
          </code>
        </div>

        <h1 className="mt-5 text-2xl font-bold tracking-tight text-civic-text sm:text-3xl">
          {title}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-civic-muted">
          {description}
        </p>

        <div className="mt-6 border-t border-civic-border pt-5">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-lg bg-civic-copper px-4 py-2 text-sm font-medium text-civic-bg transition-colors hover:bg-civic-copper-light"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Setup Overview
          </Link>
        </div>
      </section>
    </FadeIn>
  );
}
