import type { InputHTMLAttributes } from 'react'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
}

export function Input({ label, className = '', id, ...props }: InputProps) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={id} className="text-xs font-medium text-slate-400">
          {label}
        </label>
      )}
      <input
        id={id}
        className={`h-9 w-full rounded-lg border border-[#24324a] bg-[#0b1120] px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#2563eb] focus:outline-none transition-colors ${className}`}
        {...props}
      />
    </div>
  )
}
