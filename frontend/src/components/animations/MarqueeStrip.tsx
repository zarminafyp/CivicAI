import { cn } from '@/utils';

interface MarqueeStripProps {
  items: string[];
  className?: string;
}

export function MarqueeStrip({ items, className }: MarqueeStripProps) {
  const doubled = [...items, ...items];

  return (
    <div
      className={cn(
        'overflow-hidden border-y border-civic-border bg-civic-bg-secondary py-3.5 text-civic-text select-none',
        className,
      )}
      aria-label="CivicAI Capabilities Ticker"
    >
      <div className="animate-civic-marquee flex items-center gap-10">
        {doubled.map((item, idx) => (
          <div key={`${item}-${idx}`} className="flex items-center gap-10 whitespace-nowrap">
            <span className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-civic-sage">
              {item}
            </span>
            <span className="h-1.5 w-1.5 rounded-full bg-civic-copper" aria-hidden="true" />
          </div>
        ))}
      </div>
    </div>
  );
}
