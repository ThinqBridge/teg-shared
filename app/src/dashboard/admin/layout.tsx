import { Navigate, Outlet, useOutletContext } from 'react-router'

import type { AuthUser } from '../../auth'

export default function AdministratorLayout() {
  const user = useOutletContext<AuthUser>()
  if (user.role !== 'SUPERUSER') return <Navigate replace to="/dashboard" />
  return <Outlet context={user} />
}
