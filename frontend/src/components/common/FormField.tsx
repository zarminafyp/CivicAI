import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { cn } from '@/utils';

interface BaseFieldProps {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  className?: string;
  rightLabelSlot?: ReactNode;
}

function FieldWrapper({
  id,
  label,
  error,
  hint,
  required,
  className,
  rightLabelSlot,
  children,
}: BaseFieldProps & { children: ReactNode }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-xs font-semibold tracking-wide text-civic-text sm:text-[13px]">
          {label}
          {required && <span className="ml-1 text-civic-copper">*</span>}
        </label>
        {rightLabelSlot}
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-[#B42334]">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-civic-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const INPUT_BASE =
  'w-full rounded-xl border border-[#123B32]/16 bg-white/85 px-3.5 py-2.5 text-sm text-civic-text placeholder:text-civic-muted/65 shadow-[inset_0_1px_2px_rgba(18,59,50,0.03)] backdrop-blur-xs transition-all duration-150 hover:border-[#123B32]/32 focus:bg-white focus:border-civic-accent focus:ring-2 focus:ring-civic-accent/20 focus:outline-none disabled:cursor-not-allowed disabled:bg-civic-elevated/80 disabled:text-civic-muted';

export interface InputFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'>,
    BaseFieldProps {
  rightSlot?: ReactNode;
}

export function InputField({
  id,
  label,
  error,
  hint,
  required,
  className,
  rightLabelSlot,
  rightSlot,
  ...props
}: InputFieldProps) {
  return (
    <FieldWrapper
      id={id}
      label={label}
      error={error}
      hint={hint}
      required={required}
      className={className}
      rightLabelSlot={rightLabelSlot}
    >
      <div className="relative">
        <input
          id={id}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className={cn(
            INPUT_BASE,
            error && 'border-[#B42334] focus:border-[#B42334] focus:ring-[#B42334]/20',
            Boolean(rightSlot) && 'pr-11',
          )}
          {...props}
        />
        {rightSlot && (
          <div className="absolute inset-y-0 right-0 flex items-center pr-3">{rightSlot}</div>
        )}
      </div>
    </FieldWrapper>
  );
}

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectFieldProps
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'>,
    BaseFieldProps {
  options: SelectOption[];
  placeholder?: string;
}

export function SelectField({
  id,
  label,
  error,
  hint,
  required,
  className,
  rightLabelSlot,
  options,
  placeholder,
  ...props
}: SelectFieldProps) {
  return (
    <FieldWrapper
      id={id}
      label={label}
      error={error}
      hint={hint}
      required={required}
      className={className}
      rightLabelSlot={rightLabelSlot}
    >
      <select
        id={id}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={cn(
          INPUT_BASE,
          error && 'border-[#B42334] focus:border-[#B42334] focus:ring-[#B42334]/20',
        )}
        {...props}
      >
        {placeholder && (
          <option value="" className="bg-white text-civic-muted">
            {placeholder}
          </option>
        )}
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
            className="bg-white text-civic-text"
          >
            {option.label}
          </option>
        ))}
      </select>
    </FieldWrapper>
  );
}

export interface TextareaFieldProps
  extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'>,
    BaseFieldProps {}

export function TextareaField({
  id,
  label,
  error,
  hint,
  required,
  className,
  rightLabelSlot,
  rows = 4,
  ...props
}: TextareaFieldProps) {
  return (
    <FieldWrapper
      id={id}
      label={label}
      error={error}
      hint={hint}
      required={required}
      className={className}
      rightLabelSlot={rightLabelSlot}
    >
      <textarea
        id={id}
        rows={rows}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={cn(
          INPUT_BASE,
          'resize-y',
          error && 'border-[#B42334] focus:border-[#B42334] focus:ring-[#B42334]/20',
        )}
        {...props}
      />
    </FieldWrapper>
  );
}
