import { Clock, Info, Mail, MapPin, Phone, Send } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { FadeIn } from '@/components/animations';
import {
  Button,
  Container,
  FaqAccordion,
  InputField,
  SectionHeading,
  StatusBadge,
  TextareaField,
} from '@/components/common';

const CONTACT_FAQS = [
  {
    question: 'Should I use this contact form to report a pothole or civic issue?',
    answer:
      'No. To report a municipal problem, please sign in to the Citizen Portal so your complaint receives an official tracking ID, department assignment, map pin, and photo evidence record.',
  },
  {
    question: 'Does submitting this inquiry form send a live message to municipal staff?',
    answer:
      'Not yet. Public contact messaging is currently displayed as a preview form. For active municipal complaints or status inquiries, please sign in to the Citizen Portal.',
  },
];

export function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    if (!name.trim()) nextErrors.name = 'Full name is required.';
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      nextErrors.email = 'Please enter a valid email address.';
    }
    if (!subject.trim()) nextErrors.subject = 'Please provide a subject.';
    if (message.trim().length < 15) {
      nextErrors.message = 'Message must be at least 15 characters.';
    }

    setErrors(nextErrors);
    setAttemptedSubmit(Object.keys(nextErrors).length === 0);
  };

  return (
    <div className="bg-civic-bg text-civic-text">
      <section className="relative overflow-hidden border-b border-civic-border bg-civic-bg-secondary pt-28 pb-16 sm:pt-32">
        <div aria-hidden="true" className="bg-civic-grid absolute inset-0 opacity-25" />
        <Container className="relative z-10">
          <FadeIn>
            <StatusBadge label="Civic Support & Inquiries" tone="copper" />
            <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-[2.75rem]">
              Contact CivicAI
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-civic-muted sm:text-base">
              Reach out with general questions about municipal department onboarding, citizen accessibility, or platform support.
            </p>
          </FadeIn>
        </Container>
      </section>

      <section className="py-16">
        <Container>
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-5">
              <SectionHeading
                eyebrow="Support Desk"
                title="Direct Contact Details"
                description="Official support channels for general civic inquiries."
              />

              <div className="space-y-4 rounded-2xl border border-civic-border bg-civic-card p-6">
                <div className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-civic-border bg-civic-surface text-civic-sage">
                    <MapPin className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-display text-sm font-bold text-civic-text">Civic Operations Desk</h3>
                    <p className="mt-1 text-xs text-civic-muted">Municipal Digital Services Center</p>
                  </div>
                </div>
                <div className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-civic-border bg-civic-surface text-civic-copper">
                    <Mail className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-display text-sm font-bold text-civic-text">General Inquiries</h3>
                    <p className="mt-1 text-xs text-civic-muted">Managed through the Citizen Support Portal</p>
                  </div>
                </div>
                <div className="flex items-start gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-civic-border bg-civic-surface text-civic-sage">
                    <Phone className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-display text-sm font-bold text-civic-text">Helpdesk Hours</h3>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-civic-muted">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      Mon – Sat, 09:00 – 17:00
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-civic-border bg-civic-card p-6 sm:p-8">
                <h2 className="font-display text-lg font-bold text-civic-text">Send an Inquiry</h2>
                <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
                  {attemptedSubmit && (
                    <div
                      role="status"
                      className="flex items-start gap-2.5 rounded-xl border border-civic-copper/40 bg-civic-copper/15 p-4 text-xs leading-relaxed text-civic-copper-light"
                    >
                      <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <p>
                        <strong>Form Validated (Preview Only):</strong> Your inquiry fields are valid, though online contact-form delivery is not yet connected to a live support inbox. Please sign in to the Citizen Portal for municipal complaint submissions.
                      </p>
                    </div>
                  )}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <InputField
                      id="contact-name"
                      label="Full Name"
                      placeholder="Your full name"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      error={errors.name}
                    />
                    <InputField
                      id="contact-email"
                      label="Email Address"
                      type="email"
                      placeholder="name@example.com"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      error={errors.email}
                    />
                  </div>
                  <InputField
                    id="contact-subject"
                    label="Subject"
                    placeholder="General platform question or feedback"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    error={errors.subject}
                  />
                  <TextareaField
                    id="contact-message"
                    label="Message"
                    placeholder="Write your inquiry..."
                    required
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    error={errors.message}
                  />
                  <Button type="submit" variant="copper" rightIcon={<Send className="h-4 w-4" />}>
                    Send Inquiry
                  </Button>
                </form>
              </div>
            </div>
          </div>
        </Container>
      </section>

      <section className="border-t border-civic-border bg-civic-bg-secondary py-14">
        <Container size="narrow">
          <FaqAccordion items={CONTACT_FAQS} />
        </Container>
      </section>
    </div>
  );
}
