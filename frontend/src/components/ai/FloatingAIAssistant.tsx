import { AnimatePresence, motion } from 'framer-motion';
import {
  Bot,
  FilePlus2,
  Languages,
  Search,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/utils';

type Language = 'en' | 'ur';

interface ChatMessage {
  id: string;
  sender: 'assistant' | 'user';
  text: string;
}

interface AssistantCopy {
  title: string;
  subtitle: string;
  placeholder: string;
  welcome: string;
  demoNotice: string;
  suggestions: Array<{ label: string; reply: string }>;
  ctaSubmit: string;
  ctaTrack: string;
}

const COPY: Record<Language, AssistantCopy> = {
  en: {
    title: 'CivicAI Guided Help',
    subtitle: 'Interactive Citizen Assistant (EN / اردو)',
    placeholder: 'Ask about filing or tracking a complaint...',
    welcome:
      'Welcome to CivicAI. Choose a quick guide below or ask how complaint submission, multilingual support, and status tracking work.',
    demoNotice:
      'Interactive citizen help guide. Assistive categorization activates automatically once you submit a complaint through your Citizen account.',
    suggestions: [
      {
        label: 'How do I submit a complaint?',
        reply:
          'Sign in as a Citizen, open Submit Complaint, describe the issue with incident date, pin the location on the map, and attach up to 5 photos (5 MB max each).',
      },
      {
        label: 'How do I track my complaint ID?',
        reply:
          'Open Track Complaint in the Citizen Portal and enter your complaint tracking reference to follow progress updates and view resolution photos.',
      },
      {
        label: 'What languages are supported?',
        reply:
          'CivicAI helps understand civic issue descriptions written in English, Urdu (اردو), and Roman Urdu.',
      },
      {
        label: 'What happens to duplicate reports?',
        reply:
          'CivicAI helps staff recognize potentially similar reports in the same neighborhood while preserving distinct incident dates and never deleting reports automatically.',
      },
    ],
    ctaSubmit: 'Submit Complaint',
    ctaTrack: 'Track Complaint',
  },
  ur: {
    title: 'CivicAI شہری رہنمائی',
    subtitle: 'رہنما اسسٹنٹ (اردو / EN)',
    placeholder: 'شکایت درج کرنے یا ٹریکنگ کا سوال لکھیں...',
    welcome:
      'CivicAI میں خوش آمدید۔ شکایت جمع کرانے، ٹریکنگ، اور کثیر لسانی سہولت کے بارے میں نیچے سے سوال منتخب کریں۔',
    demoNotice:
      'یہ انٹرایکٹو شہری رہنمائی ہے۔ آپ کی شکایت جمع ہونے کے بعد خودکار معاون درجہ بندی کام کرتی ہے۔',
    suggestions: [
      {
        label: 'شکایت کیسے درج کروں؟',
        reply:
          'شہری پورٹل میں لاگ ان کریں، تفصیلات اور واقعے کی تاریخ لکھیں، نقشے پر مقام منتخب کریں اور زیادہ سے زیادہ 5 تصاویر منسلک کریں۔',
      },
      {
        label: 'شکایت کیسے ٹریک کروں؟',
        reply:
          'سائیڈ بار سے Track Complaint کھولیں اور اپنا ٹریکنگ آئی ڈی درج کریں۔',
      },
      {
        label: 'کون سی زبانیں سپورٹ ہیں؟',
        reply:
          'CivicAI انگریزی، اردو اور رومن اردو میں لکھی گئی شکایات کو سمجھنے اور متعلقہ محکمے تک پہنچانے میں مدد دیتا ہے۔',
      },
    ],
    ctaSubmit: 'شکایت درج کریں',
    ctaTrack: 'ٹریک کریں',
  },
};

export function FloatingAIAssistant() {
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState<Language>('en');
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 'welcome', sender: 'assistant', text: COPY.en.welcome },
  ]);

  const current = COPY[lang];

  const handleLanguageSwitch = () => {
    const next: Language = lang === 'en' ? 'ur' : 'en';
    setLang(next);
    setMessages([{ id: `welcome-${next}`, sender: 'assistant', text: COPY[next].welcome }]);
  };

  const handleQuickAsk = (question: string, answer: string) => {
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'user', text: question },
      { id: `a-${Date.now() + 1}`, sender: 'assistant', text: answer },
    ]);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;

    const lower = trimmed.toLowerCase();
    let reply =
      lang === 'ur'
        ? 'رہنمائی کے لیے شکایت کا فارم کھولیں یا اوپر دیے گئے فوری سوالات آزمائیں۔'
        : 'Use the Citizen Portal to submit a complaint with map location and photos, or track an existing report with your tracking ID.';

    if (lower.includes('track') || lower.includes('ٹریک')) {
      reply = current.suggestions[1].reply;
    } else if (lower.includes('submit') || lower.includes('photo') || lower.includes('شکایت')) {
      reply = current.suggestions[0].reply;
    } else if (lower.includes('urdu') || lower.includes('ai') || lower.includes('زبان')) {
      reply = current.suggestions[2].reply;
    }

    handleQuickAsk(trimmed, reply);
    setInput('');
  };

  return (
    <div className="fixed right-4 bottom-4 z-40 sm:right-6 sm:bottom-6">
      <AnimatePresence>
        {open && (
          <motion.section
            aria-label="CivicAI Assistant"
            initial={{ opacity: 0, y: 18, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.94 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            dir={lang === 'ur' ? 'rtl' : 'ltr'}
            className="mb-3 flex w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-2xl border border-[#E6E9E2] bg-white shadow-xl"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#E6E9E2] bg-[#DFEAE0]/70 px-4 py-3 text-[#18241F]">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-civic-border bg-civic-card text-civic-sage">
                  <Sparkles className="h-4 w-4 text-civic-copper" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-display text-sm font-bold">{current.title}</h3>
                  <p className="text-[11px] text-civic-muted">{current.subtitle}</p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleLanguageSwitch}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-civic-border bg-civic-card px-2 py-1 text-[11px] font-semibold text-civic-text transition-colors hover:border-civic-accent"
                >
                  <Languages className="h-3.5 w-3.5 text-civic-sage" aria-hidden="true" />
                  <span>{lang === 'en' ? 'اردو' : 'EN'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close CivicAI Assistant"
                  className="cursor-pointer rounded-lg p-1.5 text-civic-muted hover:bg-civic-card hover:text-civic-text"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="border-b border-civic-border bg-civic-copper/10 px-4 py-1.5 text-[11px] text-civic-copper-light">
              {current.demoNotice}
            </div>

            <div className="max-h-60 space-y-2.5 overflow-y-auto bg-civic-bg p-3.5">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    'flex',
                    msg.sender === 'user' ? 'justify-end' : 'justify-start',
                  )}
                >
                  <div
                    className={cn(
                      'max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed',
                      msg.sender === 'user'
                        ? 'bg-[#123B32] font-medium text-white'
                        : 'border border-[#E6E9E2] bg-white text-[#18241F]',
                    )}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-civic-border bg-civic-bg-secondary px-3.5 py-2.5">
              <div className="mb-2 flex flex-wrap gap-1.5">
                {current.suggestions.map((sug) => (
                  <button
                    key={sug.label}
                    type="button"
                    onClick={() => handleQuickAsk(sug.label, sug.reply)}
                    className="cursor-pointer rounded-full border border-civic-border bg-civic-surface px-2.5 py-1 text-[11px] font-medium text-civic-sage transition-colors hover:border-civic-accent hover:text-civic-text"
                  >
                    {sug.label}
                  </button>
                ))}
              </div>

              <div className="mb-2.5 grid grid-cols-2 gap-2">
                <Link
                  to="/citizen/complaints/new"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#123B32] px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#16866A]"
                >
                  <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{current.ctaSubmit}</span>
                </Link>
                <Link
                  to="/citizen/track"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#123B32]/35 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#123B32] transition-colors hover:bg-[#DFEAE0]/60"
                >
                  <Search className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{current.ctaTrack}</span>
                </Link>
              </div>

              <form onSubmit={handleSubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={current.placeholder}
                  className="w-full rounded-xl border border-[#E6E9E2] bg-white px-3 py-2 text-xs text-[#18241F] placeholder:text-[#747D76] focus:border-[#123B32] focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Send message"
                  className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[#123B32] text-[#C9E76A] transition-colors hover:bg-[#16866A] hover:text-white"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </form>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <motion.button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        whileHover={{ scale: 1.04 }}
        whileTap={{ scale: 0.96 }}
        aria-expanded={open}
        aria-label={open ? 'Close AI Assistant' : 'Open CivicAI Assistant'}
        className="flex h-12.5 cursor-pointer items-center gap-2 rounded-full border border-[#123B32]/20 bg-[#123B32] px-4 text-white shadow-lg transition-colors hover:bg-[#16866A]"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#C9E76A] text-[#123B32]">
          {open ? <X className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
        </span>
        <span className="text-xs font-bold tracking-tight">
          {open ? 'Close Help' : 'CivicAI Help'}
        </span>
      </motion.button>
    </div>
  );
}
