import { Cpu } from 'lucide-react';
import { cn } from '@/utils';

interface BrandMarkProps {
  className?: string;
  variant?: 'light' | 'dark';
  showTagline?: boolean;
}

export function BrandMark({ className, variant = 'light', showTagline = true }: BrandMarkProps) {
  const isDarkSurface = variant === 'dark';
  return (
    <div className={cn('inline-flex items-center gap-2.5', className)}>
      <span
        className={cn(
          'relative flex h-9.5 w-9.5 shrink-0 items-center justify-center rounded-xl border shadow-xs transition-colors',
          isDarkSurface
            ? 'border-white/20 bg-white/10 text-[#C9E76A]'
            : 'border-[#123B32]/15 bg-[#DFEAE0] text-[#123B32]',
        )}
      >
        <Cpu className="h-4.5 w-4.5" aria-hidden="true" />
        <span
          className={cn(
            'absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-[#C9E76A] ring-2',
            isDarkSurface ? 'ring-[#123B32]' : 'ring-white',
          )}
          aria-hidden="true"
        />
      </span>
      <div className="flex flex-col leading-none">
        <span
          className={cn(
            'font-display text-lg font-extrabold tracking-tight',
            isDarkSurface ? 'text-white' : 'text-[#18241F]',
          )}
        >
          Civic
          <span className={isDarkSurface ? 'text-[#C9E76A]' : 'text-[#16866A]'}>AI</span>
        </span>
        {showTagline && (
          <span
            className={cn(
              'mt-0.5 text-[10px] font-semibold uppercase tracking-[0.16em]',
              isDarkSurface ? 'text-[#DFEAE0]/80' : 'text-[#747D76]',
            )}
          >
            Smart Civic Care
          </span>
        )}
      </div>
    </div>
  );
}
