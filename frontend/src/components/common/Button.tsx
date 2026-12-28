import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/utils';

type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'burgundy'
  | 'champagne'
  | 'copper'
  | 'amber'
  | 'outline'
  | 'ghost'
  | 'danger'
  | 'white';
type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#123B32] text-white hover:bg-[#16866A] border border-[#123B32] hover:border-[#16866A] shadow-sm focus-visible:ring-[#16866A]/45',
  secondary:
    'bg-[#DFEAE0]/85 text-[#123B32] border border-[#123B32]/20 hover:bg-[#d2e2d4] hover:border-[#123B32]/40 backdrop-blur-xs focus-visible:ring-[#16866A]/40',
  burgundy:
    'bg-[#B42334] text-white hover:bg-[#991B2B] border border-[#B42334] shadow-sm focus-visible:ring-[#B42334]/45',
  champagne:
    'bg-[#C9E76A] text-[#123B32] hover:bg-[#d7f086] border border-[#b4d64f] shadow-sm focus-visible:ring-[#C9E76A]/65',
  copper:
    'bg-[#123B32] text-white hover:bg-[#16866A] border border-[#123B32] hover:border-[#16866A] shadow-sm focus-visible:ring-[#16866A]/45',
  amber:
    'bg-[#C9E76A] text-[#123B32] hover:bg-[#d7f086] border border-[#b4d64f] shadow-sm focus-visible:ring-[#C9E76A]/65',
  outline:
    'border border-[#123B32]/25 bg-white/80 text-[#123B32] hover:bg-[#DFEAE0]/75 hover:border-[#123B32]/50 backdrop-blur-xs shadow-2xs focus-visible:ring-[#16866A]/35',
  ghost:
    'bg-transparent text-civic-text hover:bg-[#DFEAE0]/65 hover:text-[#123B32] focus-visible:ring-civic-border',
  danger:
    'bg-[#B42334] text-white border border-[#991B2B] hover:bg-[#991B2B] focus-visible:ring-[#B42334]/50',
  white:
    'bg-white text-[#123B32] border border-white hover:bg-[#C9E76A] hover:border-[#C9E76A] shadow-sm focus-visible:ring-white/60',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8.5 px-3 text-xs gap-1.5 rounded-lg',
  md: 'h-10 px-4.5 text-sm gap-2 rounded-xl',
  lg: 'h-11.5 px-5.5 text-sm sm:text-[15px] gap-2 rounded-xl',
};

export function Button({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  leftIcon,
  rightIcon,
  fullWidth = false,
  className,
  disabled,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      className={cn(
        'inline-flex cursor-pointer items-center justify-center font-semibold tracking-tight transition-all duration-200 hover:-translate-y-[1px] active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-civic-bg focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth && 'w-full',
        className,
      )}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        leftIcon
      )}
      <span>{children}</span>
      {!isLoading && rightIcon}
    </button>
  );
}
