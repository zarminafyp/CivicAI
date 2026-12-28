import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, Container, StatusBadge } from '@/components/common';

export function PrivacyPolicyPage() {
  return (
    <div className="bg-civic-bg pt-28 pb-20 text-civic-text">
      <Container size="narrow">
        <div className="rounded-2xl border border-civic-border bg-civic-card p-6 shadow-sm sm:p-10">
          <StatusBadge label="Legal & Governance" tone="sage" />
          <h1 className="mt-4 font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Privacy Policy
          </h1>
          <p className="mt-1.5 text-xs text-civic-muted">
            CivicAI — Smart Citizen Complaint Management System
          </p>

          <div className="mt-6 space-y-4 text-sm leading-relaxed text-civic-muted">
            <p>
              CivicAI collects only the contact and complaint details required to authenticate accounts, route civic reports to the responsible municipal department, and share resolution updates with citizens.
            </p>
            <h2 className="font-display text-base font-bold text-civic-text">
              1. Protected Evidence &amp; Personal Privacy
            </h2>
            <p>
              Uploaded photographs are accessible only to authenticated authorized staff handling the complaint and the citizen who submitted it. Area-level issue summaries omit personal citizen names, emails, and phone numbers.
            </p>
            <h2 className="font-display text-base font-bold text-civic-text">
              2. Responsible Use of Automated Assistance
            </h2>
            <p>
              Automated classification and duplicate-checking tools serve strictly as decision support for citizens and staff. They never automatically delete, close, or merge citizen complaints without human review.
            </p>
          </div>

          <div className="mt-8 border-t border-civic-border pt-6">
            <Link to="/">
              <Button variant="outline" leftIcon={<ArrowLeft className="h-4 w-4" />}>
                Back to Homepage
              </Button>
            </Link>
          </div>
        </div>
      </Container>
    </div>
  );
}

export function TermsConditionsPage() {
  return (
    <div className="bg-civic-bg pt-28 pb-20 text-civic-text">
      <Container size="narrow">
        <div className="rounded-2xl border border-civic-border bg-civic-card p-6 shadow-sm sm:p-10">
          <StatusBadge label="Legal & Governance" tone="copper" />
          <h1 className="mt-4 font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Terms &amp; Conditions
          </h1>
          <p className="mt-1.5 text-xs text-civic-muted">
            CivicAI — Smart Citizen Complaint Management System
          </p>

          <div className="mt-6 space-y-4 text-sm leading-relaxed text-civic-muted">
            <p>
              By using CivicAI, residents agree to submit accurate municipal reports and keep uploaded photographs limited to relevant civic infrastructure evidence (up to 5 photos per report, maximum 5 MB each, JPG, JPEG, PNG, or WEBP).
            </p>
            <h2 className="font-display text-base font-bold text-civic-text">
              Account Access &amp; Responsibilities
            </h2>
            <p>
              Citizen registration is open for public reporting. Municipal Officer and Administrator portals are restricted strictly to authorized personnel provisioned by system administrators.
            </p>
          </div>

          <div className="mt-8 border-t border-civic-border pt-6">
            <Link to="/">
              <Button variant="outline" leftIcon={<ArrowLeft className="h-4 w-4" />}>
                Back to Homepage
              </Button>
            </Link>
          </div>
        </div>
      </Container>
    </div>
  );
}
