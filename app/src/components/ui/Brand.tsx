import { Link } from 'react-router'
import { twMerge } from 'tailwind-merge'

import logoBlack from '../../assets/thinqbridge-logo-dark.svg'
import logoWhite from '../../assets/thinqbridge-logo.svg'

export function Brand({ className, to = '/login' }: { className?: string; to?: string }) {
  return (
    <Link
      aria-label="ThinqBridge home"
      className={twMerge('inline-flex size-16 shrink-0 items-center justify-center no-underline sm:size-20', className)}
      to={to}
    >
      <img
        alt="ThinqBridge"
        className="size-full object-contain dark:hidden"
        height={918}
        src={logoBlack}
        width={895}
      />
      <img
        alt="ThinqBridge"
        className="hidden size-full object-contain dark:block"
        height={918}
        src={logoWhite}
        width={895}
      />
    </Link>
  )
}
