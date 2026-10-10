import { ArrowRight, Check, Fingerprint } from 'lucide-react'
import { Link } from 'react-router'

import type { AuthUser } from '../auth'

import { PageHeading } from '../components/ui'

export default function Overview({ user }: { user: AuthUser }) {
  return (
    <>
      <PageHeading className="mb-12" eyebrow="Overview" title={`Welcome, ${user.firstName}.`}>
        <p>{user.email}</p>
      </PageHeading>
      <section aria-labelledby="account-title" className="border-t border-border-subtle py-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lead font-semibold" id="account-title">
            Account details
          </h2>
          <span className="inline-flex items-center gap-1.5 text-small text-success">
            <Check size={14} /> Email verified
          </span>
        </div>
        <dl className="grid grid-cols-1 gap-8 sm:grid-cols-2">
          <div className="space-y-2">
            <dt className="text-small text-text-secondary">First name</dt>
            <dd className="text-body wrap-break-word">{user.firstName}</dd>
          </div>
          <div className="space-y-2">
            <dt className="text-small text-text-secondary">Last name</dt>
            <dd className="text-body wrap-break-word">{user.lastName}</dd>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <dt className="text-small text-text-secondary">Email address</dt>
            <dd className="text-body wrap-break-word">{user.email}</dd>
          </div>
        </dl>
      </section>
      <Link
        className="mt-6 flex items-center gap-3 border-y border-border-subtle py-6 text-body hover:text-link-hover"
        to="/dashboard/settings"
      >
        <Fingerprint size={22} />
        <span>Manage your passkeys</span>
        <ArrowRight className="ml-auto shrink-0" size={18} />
      </Link>
    </>
  )
}