import type { LucideIcon } from 'lucide-react'

import { twMerge } from 'tailwind-merge'

import type { ButtonProps } from './Button'

import { Button } from './Button'

type IconButtonProps = { icon: LucideIcon; label: string } & Omit<ButtonProps, 'children' | 'icon' | 'trailingIcon'>

export function IconButton({ className, icon: Icon, label, loading = false, ...props }: IconButtonProps) {
  return (
    <Button
      {...props}
      aria-label={label}
      className={twMerge('size-11 shrink-0 p-0', className)}
      icon={Icon}
      loading={loading}
      title={label}
      variant={props.variant ?? 'ghost'}
    />
  )
}
