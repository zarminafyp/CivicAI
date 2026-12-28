import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Menu, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ScrollProgressBar } from '@/components/animations';
import { BrandMark, Button, Container } from '@/components/common';
import { useAuth } from '@/hooks';
import { cn } from '@/utils';

const HOME_SCROLL_LINKS = [
  { id: 'hero', label: 'Home' },
  { id: 'how-it-works', label: 'How It Works' },
  { id: 'ai-technology', label: 'Smart Technology' },
  { id: 'services', label: 'Services' },
] as const;

export function PublicNavbar() {
  const { isAuthenticated, user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('hero');
  const location = useLocation();
  const navigate = useNavigate();

  const isHomePage = location.pathname === '/';

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 48);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (!isHomePage) return;

    const sectionIds = HOME_SCROLL_LINKS.map((item) => item.id);
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id);
          }
        });
      },
      { rootMargin: '-38% 0px -48% 0px', threshold: 0.05 },
    );

    sectionIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [isHomePage]);

  const scrollToSection = (id: string) => {
    setMobileOpen(false);
    if (!isHomePage) {
      navigate('/', { state: { scrollTo: id } });
      return;
    }
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const showCitizenPortalBtn = isAuthenticated && user?.role === 'citizen';
  const showStaffPortalBtn =
    isAuthenticated && user !== null && (user.role === 'officer' || user.role === 'admin');
  const staffPortalPath = user?.role === 'admin' ? '/admin/dashboard' : '/officer/dashboard';
  const staffPortalLabel = user?.role === 'admin' ? 'Admin Portal' : 'Officer Portal';
  const overDarkHero = isHomePage && !scrolled && !mobileOpen;

  return (
    <header
      className={cn(
        'fixed inset-x-0 top-0 z-40 transition-all duration-300',
        overDarkHero
          ? 'border-b border-white/14 bg-gradient-to-b from-[#0E2E27]/78 via-[#123B32]/45 to-transparent backdrop-blur-md'
          : 'border-b border-[#123B32]/12 bg-white/84 shadow-[0_6px_24px_-8px_rgba(18,59,50,0.10)] backdrop-blur-xl',
      )}
    >
      <ScrollProgressBar />
      <Container>
        <nav
          className="flex h-18 items-center justify-between gap-4"
          aria-label="Primary Navigation"
        >
          <Link to="/" onClick={() => setMobileOpen(false)} aria-label="CivicAI Home">
            <BrandMark variant={overDarkHero ? 'dark' : 'light'} />
          </Link>

          {/* Desktop Public Navigation */}
          <div className="hidden items-center gap-1 xl:flex">
            {HOME_SCROLL_LINKS.map((item) => {
              const isActive = isHomePage && activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  className={cn(
                    'group relative cursor-pointer rounded-xl px-3 py-2 text-[13px] font-medium transition-colors',
                    overDarkHero
                      ? isActive
                        ? 'text-[#C9E76A]'
                        : 'text-white/85 hover:text-white'
                      : isActive
                        ? 'text-[#123B32]'
                        : 'text-[#5C665F] hover:text-[#18241F]',
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId="civicNavActiveBg"
                      transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                      className={cn(
                        'absolute inset-0 rounded-xl',
                        overDarkHero
                          ? 'border border-white/15 bg-white/10'
                          : 'border border-[#123B32]/12 bg-[#DFEAE0]',
                      )}
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      'absolute right-3 bottom-1 left-3 h-0.5 origin-left scale-x-0 rounded-full transition-transform duration-200 group-hover:scale-x-100',
                      overDarkHero ? 'bg-[#C9E76A]' : 'bg-[#16866A]',
                      isActive && 'scale-x-100',
                    )}
                  />
                </button>
              );
            })}

            <NavLink
              to="/about"
              className={({ isActive }) =>
                cn(
                  'rounded-xl px-3 py-2 text-[13px] font-medium transition-colors',
                  overDarkHero
                    ? isActive
                      ? 'bg-white/15 text-[#C9E76A]'
                      : 'text-white/85 hover:text-white'
                    : isActive
                      ? 'border border-[#123B32]/12 bg-[#DFEAE0] text-[#123B32]'
                      : 'text-[#5C665F] hover:text-[#18241F]',
                )
              }
            >
              About
            </NavLink>
            <NavLink
              to="/contact"
              className={({ isActive }) =>
                cn(
                  'rounded-xl px-3 py-2 text-[13px] font-medium transition-colors',
                  overDarkHero
                    ? isActive
                      ? 'bg-white/15 text-[#C9E76A]'
                      : 'text-white/85 hover:text-white'
                    : isActive
                      ? 'border border-[#123B32]/12 bg-[#DFEAE0] text-[#123B32]'
                      : 'text-[#5C665F] hover:text-[#18241F]',
                )
              }
            >
              Contact
            </NavLink>
          </div>

          {/* Right Actions: Citizen Login + Report an Issue */}
          <div className="hidden items-center gap-2.5 lg:flex">
            {showCitizenPortalBtn ? (
              <>
                <Link to="/citizen/dashboard">
                  <Button variant={overDarkHero ? 'white' : 'outline'} size="sm">
                    Citizen Dashboard
                  </Button>
                </Link>
                <Link to="/citizen/complaints/new">
                  <Button
                    variant={overDarkHero ? 'champagne' : 'primary'}
                    size="sm"
                    rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                  >
                    Report an Issue
                  </Button>
                </Link>
              </>
            ) : showStaffPortalBtn ? (
              <>
                <Link to={staffPortalPath}>
                  <Button variant={overDarkHero ? 'white' : 'outline'} size="sm">
                    {staffPortalLabel}
                  </Button>
                </Link>
                <Link to="/login">
                  <Button
                    variant={overDarkHero ? 'ghost' : 'outline'}
                    size="sm"
                    className={
                      overDarkHero
                        ? 'border border-white/25 text-white hover:bg-white/12 hover:text-[#C9E76A]'
                        : undefined
                    }
                  >
                    Citizen Login
                  </Button>
                </Link>
              </>
            ) : (
              <>
                <Link to="/login">
                  <Button
                    variant={overDarkHero ? 'ghost' : 'outline'}
                    size="sm"
                    className={
                      overDarkHero
                        ? 'border border-white/25 text-white hover:bg-white/12 hover:text-[#C9E76A]'
                        : undefined
                    }
                  >
                    Login
                  </Button>
                </Link>
                <Link to="/citizen/complaints/new">
                  <Button
                    variant={overDarkHero ? 'champagne' : 'primary'}
                    size="sm"
                    rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                  >
                    Report an Issue
                  </Button>
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className={cn(
              'inline-flex cursor-pointer items-center justify-center rounded-xl border p-2 transition-colors xl:hidden',
              overDarkHero
                ? 'border-white/25 bg-white/10 text-white hover:bg-white/20'
                : 'border-[#E6E9E2] bg-white text-[#18241F] hover:border-[#123B32]',
            )}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </nav>

        {/* Responsive Mobile / Tablet Drawer */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden border-t border-[#E6E9E2] bg-white py-4 xl:hidden"
            >
              <div className="flex flex-col gap-1.5">
                {HOME_SCROLL_LINKS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => scrollToSection(item.id)}
                    className="cursor-pointer rounded-xl px-4 py-2.5 text-left text-sm font-medium text-[#18241F] transition-colors hover:bg-[#DFEAE0]/70"
                  >
                    {item.label}
                  </button>
                ))}
                <Link
                  to="/about"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl px-4 py-2.5 text-sm font-medium text-[#5C665F] hover:bg-[#DFEAE0]/70 hover:text-[#18241F]"
                >
                  About
                </Link>
                <Link
                  to="/contact"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl px-4 py-2.5 text-sm font-medium text-[#5C665F] hover:bg-[#DFEAE0]/70 hover:text-[#18241F]"
                >
                  Contact
                </Link>

                <div className="mt-2 grid gap-2 border-t border-[#E6E9E2] pt-3 sm:grid-cols-2">
                  {showCitizenPortalBtn ? (
                    <>
                      <Link to="/citizen/dashboard" onClick={() => setMobileOpen(false)}>
                        <Button variant="outline" size="md" fullWidth>
                          Citizen Dashboard
                        </Button>
                      </Link>
                      <Link to="/citizen/complaints/new" onClick={() => setMobileOpen(false)}>
                        <Button variant="primary" size="md" fullWidth>
                          Report an Issue
                        </Button>
                      </Link>
                    </>
                  ) : showStaffPortalBtn ? (
                    <>
                      <Link to={staffPortalPath} onClick={() => setMobileOpen(false)}>
                        <Button variant="primary" size="md" fullWidth>
                          {staffPortalLabel}
                        </Button>
                      </Link>
                      <Link to="/login" onClick={() => setMobileOpen(false)}>
                        <Button variant="outline" size="md" fullWidth>
                          Citizen Login
                        </Button>
                      </Link>
                    </>
                  ) : (
                    <>
                      <Link to="/login" onClick={() => setMobileOpen(false)}>
                        <Button variant="outline" size="md" fullWidth>
                          Login
                        </Button>
                      </Link>
                      <Link to="/citizen/complaints/new" onClick={() => setMobileOpen(false)}>
                        <Button variant="primary" size="md" fullWidth>
                          Report an Issue
                        </Button>
                      </Link>
                    </>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </Container>
    </header>
  );
}
