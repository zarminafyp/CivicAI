import { ArrowUpRight, Mail, MapPin, MessageSquare } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrandMark, Container } from '@/components/common';

const CURRENT_YEAR = new Date().getFullYear();

export function PublicFooter() {
  return (
    <footer className="border-t border-[#E6E9E2] bg-white text-[#18241F]">
      <Container className="py-14">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <BrandMark variant="light" />
            <p className="mt-4 max-w-sm text-xs leading-relaxed text-[#5C665F] sm:text-sm">
              CivicAI connects citizens, intelligent complaint routing, and public service teams for transparent urban care.
            </p>
          </div>

          <div className="grid gap-8 sm:grid-cols-3 lg:col-span-8">
            <div>
              <h3 className="font-display text-xs font-bold uppercase tracking-[0.18em] text-[#16866A]">
                Navigation
              </h3>
              <ul className="mt-3.5 space-y-2.5 text-xs sm:text-sm">
                <li>
                  <Link to="/" className="text-[#5C665F] transition-colors hover:text-[#123B32]">
                    Home
                  </Link>
                </li>
                <li>
                  <Link
                    to="/how-it-works"
                    className="text-[#5C665F] transition-colors hover:text-[#123B32]"
                  >
                    How It Works
                  </Link>
                </li>
                <li>
                  <Link
                    to="/"
                    state={{ scrollTo: 'ai-technology' }}
                    className="text-[#5C665F] transition-colors hover:text-[#123B32]"
                  >
                    Smart Technology
                  </Link>
                </li>
                <li>
                  <Link
                    to="/"
                    state={{ scrollTo: 'services' }}
                    className="text-[#5C665F] transition-colors hover:text-[#123B32]"
                  >
                    Services
                  </Link>
                </li>
                <li>
                  <Link to="/about" className="text-[#5C665F] transition-colors hover:text-[#123B32]">
                    About
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-display text-xs font-bold uppercase tracking-[0.18em] text-[#16866A]">
                Citizen Services
              </h3>
              <ul className="mt-3.5 space-y-2.5 text-xs sm:text-sm">
                <li>
                  <Link
                    to="/citizen/complaints/new"
                    className="inline-flex items-center gap-1 text-[#5C665F] transition-colors hover:text-[#123B32]"
                  >
                    Report an Issue
                    <ArrowUpRight className="h-3.5 w-3.5 text-[#16866A]" aria-hidden="true" />
                  </Link>
                </li>
                <li>
                  <Link
                    to="/citizen/track"
                    className="text-[#5C665F] transition-colors hover:text-[#123B32]"
                  >
                    Track Complaint
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="text-[#5C665F] transition-colors hover:text-[#123B32]">
                    Login
                  </Link>
                </li>
                <li>
                  <Link
                    to="/register"
                    className="text-[#5C665F] transition-colors hover:text-[#123B32]"
                  >
                    Create Citizen Account
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-display text-xs font-bold uppercase tracking-[0.18em] text-[#16866A]">
                Citizen Support
              </h3>
              <ul className="mt-3.5 space-y-2.5 text-xs text-[#5C665F] sm:text-sm">
                <li className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#16866A]" aria-hidden="true" />
                  <span>Municipal Digital Services Center</span>
                </li>
                <li className="flex items-center gap-2">
                  <Mail className="h-4 w-4 shrink-0 text-[#16866A]" aria-hidden="true" />
                  <Link to="/contact" className="hover:text-[#123B32]">
                    Contact &amp; Support Form
                  </Link>
                </li>
                <li className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 shrink-0 text-[#16866A]" aria-hidden="true" />
                  <span>Mon – Sat, 09:00 – 17:00</span>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-[#E6E9E2] pt-6 text-xs text-[#747D76] sm:flex-row">
          <p>&copy; {CURRENT_YEAR} CivicAI — Smart Citizen Complaint Management System.</p>
          <div className="flex items-center gap-6">
            <Link to="/privacy-policy" className="transition-colors hover:text-[#123B32]">
              Privacy Policy
            </Link>
            <Link to="/terms" className="transition-colors hover:text-[#123B32]">
              Terms &amp; Conditions
            </Link>
            <Link to="/contact" className="transition-colors hover:text-[#123B32]">
              Contact
            </Link>
          </div>
        </div>
      </Container>
    </footer>
  );
}
