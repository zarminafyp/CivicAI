import { ArrowLeft, Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, Container } from '@/components/common';

export function NotFoundPage() {
  return (
    <div className="flex min-h-[80vh] items-center justify-center bg-civic-bg pt-24 pb-24 text-civic-text">
      <Container size="narrow" className="text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-civic-border bg-civic-surface text-civic-sage">
          <Compass className="h-7 w-7" aria-hidden="true" />
        </div>
        <p className="mt-4 font-mono text-xs font-bold uppercase tracking-[0.2em] text-civic-copper-light">
          404 &mdash; Page Not Found
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">
          We Couldn&apos;t Find That Page
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-civic-muted">
          The requested route does not exist or may have moved. Return to CivicAI home or sign in to your portal.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link to="/">
            <Button variant="primary" leftIcon={<ArrowLeft className="h-4 w-4" />}>
              Back to Homepage
            </Button>
          </Link>
          <Link to="/login">
            <Button variant="outline">Citizen Login</Button>
          </Link>
        </div>
      </Container>
    </div>
  );
}
