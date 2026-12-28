import type { ReactNode } from 'react';
import { cn } from '@/utils';

interface SectionHeadingProps {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: 'left' | 'center';
  theme?: 'light' | 'dark';
  rightSlot?: ReactNode;
  className?: string;
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = 'left',
  rightSlot,
  className,
}: SectionHeadingProps) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3',
        align === 'center' && 'items-center text-center',
        Boolean(rightSlot) && 'lg:flex-row lg:items-end lg:justify-between',
        className,
      )}
    >
      <div className={cn(align === 'center' ? 'max-w-2xl' : 'max-w-2xl')}>
        {eyebrow && (
          <div className="mb-3 inline-flex items-center gap-2.5">
            <span className="h-2 w-6 rounded-full bg-[#C9E76A] ring-1 ring-[#123B32]/20" aria-hidden="true" />
            <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#16866A]">
              {eyebrow}
            </span>
          </div>
        )}
        <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#18241F] sm:text-3xl lg:text-[2.45rem] lg:leading-[1.12]">
          {title}
        </h2>
        {description && (
          <p className="mt-3.5 text-sm leading-relaxed text-[#5C665F] sm:text-base">
            {description}
          </p>
        )}
      </div>
      {rightSlot && <div className="shrink-0">{rightSlot}</div>}
    </div>
  );
}
