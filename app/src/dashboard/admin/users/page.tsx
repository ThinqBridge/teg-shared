import type { ColDef, ICellRendererParams } from 'ag-grid-community'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Clock3, Info, KeyRound, LogOut, Pencil, Plus, RotateCw, Save, Trash2, Users, X } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useOutletContext } from 'react-router'

import type { AuthUser } from '../../../auth'

import { Button, Feedback, IconButton, Select, Switch, Tabs, TextField } from '../../../components/ui'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog'
import { DataGrid } from '../../../components/ui/DataGrid'
import { Drawer } from '../../../components/ui/Drawer'
import { useTRPC } from '../../../trpc'
import { runAsyncAction } from '../../../utils/async'
import { notificationFeedback } from '../../../utils/notifications'
import { UserMetadata } from './UserMetadata'

export default function AdministratorUsersPage() {
  const formId = useId()
  const [userTab, setUserTab] = useState('profile')
  const user = useOutletContext<AuthUser>()
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const users = useQuery(trpc.admin.users.list.queryOptions(undefined, { retry: false }))
  const updateUser = useMutation(trpc.admin.users.update.mutationOptions())
  const createUser = useMutation(trpc.admin.users.create.mutationOptions())
  const deleteUser = useMutation(trpc.admin.users.delete.mutationOptions())
  const revokeSessions = useMutation(trpc.admin.users.revokeSessions.mutationOptions())
  type UserRow = NonNullable<typeof users.data>[number]
  type UserDraft = { id: null | string } & Pick<UserRow, 'email' | 'firstName' | 'lastName' | 'locked' | 'role'>
  const {
    control,
    formState: { errors },
    handleSubmit,
    register,
    reset
  } = useForm<UserDraft>({
    defaultValues: { email: '', firstName: '', id: null, lastName: '', locked: false, role: 'USER' }
  })
  const [editor, setEditor] = useState<null | UserDraft>(null)
  const [deleting, setDeleting] = useState<null | UserRow>(null)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [verificationFilter, setVerificationFilter] = useState('all')
  const [lockedFilter, setLockedFilter] = useState('all')
  const [busy, setBusy] = useState(false)
  const { setError, setNotice } = notificationFeedback
  const details = useQuery(
    trpc.admin.users.details.queryOptions({ id: editor?.id ?? '' }, { enabled: Boolean(editor?.id), retry: false })
  )
  const deletePasskey = useMutation(trpc.admin.users.deletePasskey.mutationOptions())

  useEffect(() => {
    if (editor) reset(editor)
  }, [editor, reset])

  async function refreshUsers() {
    await queryClient.invalidateQueries({ queryKey: trpc.admin.users.list.queryKey() })
    await queryClient.invalidateQueries({ queryKey: trpc.dashboard.queryKey() })
  }

  async function saveUser(values: UserDraft) {
    if (!editor) return
    const current = { ...editor, ...values, id: editor.id }
    await runAsyncAction(
      async () => {
        const values = {
          email: current.email,
          firstName: current.firstName,
          lastName: current.lastName,
          locked: current.locked,
          role: current.role
        }
        if (current.id) await updateUser.mutateAsync({ ...values, id: current.id })
        else await createUser.mutateAsync(values)
        setEditor(null)
        await refreshUsers()
        const identity = `${current.firstName} ${current.lastName} (${current.email})`
        setNotice(
          current.id ? 'User updated.' : 'User created.',
          current.id ? `${identity} has been updated.` : `${identity} was added as a ${current.role.toLowerCase()}.`
        )
      },
      { setBusy, setError, setNotice }
    )
  }

  async function removeUser() {
    if (!deleting) return
    const current = deleting
    await runAsyncAction(
      async () => {
        await deleteUser.mutateAsync({ id: current.id })
        setDeleting(null)
        await refreshUsers()
        setNotice(
          'User deleted.',
          `${current.firstName} ${current.lastName} (${current.email}) was permanently removed.`
        )
      },
      { setBusy, setError, setNotice }
    )
  }

  async function revokeUserSessions(id: string) {
    await runAsyncAction(
      async () => {
        await revokeSessions.mutateAsync({ id })
        const current = users.data?.find((row) => row.id === id)
        setNotice(
          'User sessions revoked.',
          current
            ? `All active sessions for ${current.firstName} ${current.lastName} (${current.email}) were revoked.`
            : undefined
        )
      },
      { setBusy, setError, setNotice }
    )
  }

  async function removePasskey(passkeyId: string) {
    if (!editor?.id) return
    const id = editor.id
    await runAsyncAction(
      async () => {
        await deletePasskey.mutateAsync({ id, passkeyId })
        await queryClient.invalidateQueries({ queryKey: trpc.admin.users.details.queryKey({ id }) })
        setNotice(
          'Passkey deleted and user sessions revoked.',
          `The passkey and active sessions for ${editor.email} were removed.`
        )
      },
      { setBusy, setError, setNotice }
    )
  }

  const columns: ColDef<UserRow>[] = [
    {
      headerName: 'Name',
      minWidth: 180,
      valueGetter: ({ data }) => (data ? `${data.firstName} ${data.lastName}` : '')
    },
    { field: 'email', minWidth: 240 },
    { field: 'role', minWidth: 160 },
    {
      cellDataType: false,
      cellRenderer: ({ value }: ICellRendererParams<UserRow, boolean>) => (
        <span
          aria-label={value ? 'Email verified' : 'Email not verified'}
          role="img"
          title={value ? 'Verified' : 'Unverified'}
        >
          {value ? (
            <Check aria-hidden className="text-success" size={18} strokeWidth={3} />
          ) : (
            <X aria-hidden className="text-text-tertiary" size={18} />
          )}
        </span>
      ),
      field: 'emailVerified',
      headerName: 'Email verified',
      valueFormatter: ({ value }) => (value ? 'Verified' : 'Unverified')
    },
    {
      field: 'createdAt',
      headerName: 'Joined',
      valueFormatter: ({ value }) => (value ? new Date(value).toLocaleDateString() : '')
    },
    {
      cellRenderer: ({ data }: ICellRendererParams<UserRow>) =>
        data ? (
          <div className="flex h-full items-center gap-1">
            <IconButton
              disabled={busy || editor !== null}
              icon={Pencil}
              label={`Edit ${data.email}`}
              onClick={() => {
                setError('')
                setNotice('')
                setDeleting(null)
                setUserTab('profile')
                setEditor(data)
              }}
            />
            <IconButton
              disabled={busy || data.id === user.id}
              icon={LogOut}
              label={`Revoke sessions for ${data.email}`}
              onClick={() => void revokeUserSessions(data.id)}
            />
            <IconButton
              className="text-danger"
              disabled={busy || data.id === user.id || editor !== null}
              icon={Trash2}
              label={`Delete ${data.email}`}
              onClick={() => {
                setError('')
                setDeleting(data)
              }}
            />
          </div>
        ) : null,
      colId: 'actions',
      filter: false,
      flex: 0,
      headerName: 'Actions',
      minWidth: 0,
      pinned: 'right',
      sortable: false
    }
  ]

  return (
    <>
      <h1 className="mb-4 text-lead font-semibold">Users</h1>
      {editor && (
        <Drawer
          disabled={busy}
          footer={
            <>
              <Button disabled={busy} icon={X} onClick={() => setEditor(null)} variant="secondary">
                Cancel
              </Button>
              {userTab === 'profile' && (
                <Button form={formId} icon={Save} loading={busy} type="submit">
                  {editor.id ? 'Save user' : 'Create user'}
                </Button>
              )}
            </>
          }
          onClose={() => {
            setEditor(null)
            setError('')
          }}
          returnFocusLabel={editor.id ? `Edit ${users.data?.find((row) => row.id === editor.id)?.email}` : 'New user'}
          title={editor.id ? 'Edit user' : 'New user'}
        >
          <Tabs
            disabled={busy}
            items={[
              {
                content: (
                  <form className="grid gap-8" id={formId} onSubmit={handleSubmit(saveUser)}>
                    <div className="border-b border-border-subtle pb-5">
                      <h3 className="text-lead font-semibold">User details</h3>
                      <p className="mt-1 text-small text-text-secondary">
                        Manage profile information and account access.
                      </p>
                    </div>
                    <div className="grid gap-7">
                      <TextField
                        autoComplete="off"
                        description={
                          editor.id
                            ? 'Changing the email clears verification and signs the user out.'
                            : 'The user will verify this address when signing in.'
                        }
                        disabled={busy}
                        error={errors.email?.message}
                        label="Email address"
                        type="email"
                        {...register('email', {
                          pattern: { message: 'Enter a valid email address.', value: /^\S+@\S+\.\S+$/ },
                          required: 'Enter an email address.'
                        })}
                      />
                      <div className="grid gap-6 sm:grid-cols-2">
                        <TextField
                          description="Use the person's given name."
                          disabled={busy}
                          error={errors.firstName?.message}
                          label="First name"
                          maxLength={80}
                          {...register('firstName', {
                            maxLength: { message: 'First name must be 80 characters or fewer.', value: 80 },
                            required: 'Enter a first name.'
                          })}
                        />
                        <TextField
                          description="Use the person's family name."
                          disabled={busy}
                          error={errors.lastName?.message}
                          label="Last name"
                          maxLength={80}
                          {...register('lastName', {
                            maxLength: { message: 'Last name must be 80 characters or fewer.', value: 80 },
                            required: 'Enter a last name.'
                          })}
                        />
                      </div>
                    </div>
                    <div className="grid gap-7">
                      <Controller
                        control={control}
                        name="role"
                        render={({ field }) => (
                          <Select
                            description="Controls administrator access."
                            disabled={busy || editor.id === user.id}
                            error={errors.role?.message}
                            label="Role"
                            onValueChange={field.onChange}
                            options={[
                              { label: 'USER', value: 'USER' },
                              { label: 'SUPERUSER', value: 'SUPERUSER' }
                            ]}
                            value={field.value}
                          />
                        )}
                        rules={{ required: 'Select a role.' }}
                      />
                      <Controller
                        control={control}
                        name="locked"
                        render={({ field }) => (
                          <Switch
                            checked={field.value}
                            checkedLabel="Locked"
                            description="Prevent sign-in and revoke active sessions."
                            disabled={busy || editor.id === user.id}
                            error={errors.locked?.message}
                            label="Lock account"
                            onCheckedChange={field.onChange}
                            uncheckedLabel="Unlocked"
                          />
                        )}
                      />
                    </div>
                  </form>
                ),
                icon: Pencil,
                label: 'Profile',
                value: 'profile'
              },
              ...(editor.id
                ? (['information', 'sessions', 'accounts', 'passkeys'] as const).map((view) => ({
                    content: details.isPending ? (
                      <Feedback variant="info">Loading user metadata...</Feedback>
                    ) : details.isError ? (
                      <>
                        <Feedback>Unable to load user metadata.</Feedback>
                        <Button icon={RotateCw} onClick={() => void details.refetch()} variant="secondary">
                          Try again
                        </Button>
                      </>
                    ) : (
                      <UserMetadata busy={busy} details={details.data} onDeletePasskey={removePasskey} view={view} />
                    ),
                    icon:
                      view === 'passkeys'
                        ? KeyRound
                        : view === 'sessions'
                          ? Clock3
                          : view === 'accounts'
                            ? Users
                            : Info,
                    label:
                      view === 'passkeys'
                        ? 'Passkeys'
                        : view === 'sessions'
                          ? 'Sessions'
                          : view === 'accounts'
                            ? 'Linked accounts'
                            : 'Information',
                    value: view
                  }))
                : [])
            ]}
            label="User details"
            onValueChange={setUserTab}
            value={userTab}
          />
        </Drawer>
      )}
      {deleting && (
        <ConfirmDialog
          busy={busy}
          message={`Delete ${deleting.email}? This permanently removes the account and its sign-in credentials.`}
          onCancel={() => setDeleting(null)}
          onConfirm={() => void removeUser()}
          returnFocusLabel={`Delete ${deleting.email}`}
          title="Delete user"
        />
      )}
      <div className="mb-4 grid grid-cols-1 items-end gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-[auto_minmax(180px,1fr)_160px_180px_160px_auto]">
        <Button
          disabled={busy || editor !== null}
          icon={Plus}
          onClick={() => {
            setDeleting(null)
            setUserTab('profile')
            setEditor({ email: '', firstName: '', id: null, lastName: '', locked: false, role: 'USER' })
          }}
        >
          New user
        </Button>
        <TextField
          label="Search users"
          onChange={(event) => setSearch(event.target.value)}
          type="search"
          value={search}
        />
        <Select
          label="Role"
          onValueChange={setRoleFilter}
          options={[
            { label: '', value: 'all' },
            { label: 'SUPERUSER', value: 'SUPERUSER' },
            { label: 'USER', value: 'USER' }
          ]}
          value={roleFilter}
        />
        <Select
          label="Email verification"
          onValueChange={setVerificationFilter}
          options={[
            { label: '', value: 'all' },
            { label: 'Verified', value: 'verified' },
            { label: 'Unverified', value: 'unverified' }
          ]}
          value={verificationFilter}
        />
        <Select
          label="Account lock"
          onValueChange={setLockedFilter}
          options={[
            { label: '', value: 'all' },
            { label: 'Locked', value: 'locked' },
            { label: 'Unlocked', value: 'unlocked' }
          ]}
          value={lockedFilter}
        />
        <IconButton
          className="size-13 min-h-13"
          disabled={!search && roleFilter === 'all' && verificationFilter === 'all' && lockedFilter === 'all'}
          icon={RotateCw}
          label="Reset user filters"
          onClick={() => {
            setSearch('')
            setRoleFilter('all')
            setVerificationFilter('all')
            setLockedFilter('all')
          }}
        />
      </div>
      {users.isPending ? (
        <Feedback variant="info">Loading users...</Feedback>
      ) : users.isError ? (
        <>
          <Feedback>{users.error.message}</Feedback>
          <Button className="mt-3" icon={RotateCw} onClick={() => void users.refetch()} variant="secondary">
            Try again
          </Button>
        </>
      ) : (
        <DataGrid
          columns={columns}
          rows={users.data.filter(
            (row) =>
              (roleFilter === 'all' || row.role === roleFilter) &&
              (verificationFilter === 'all' || row.emailVerified === (verificationFilter === 'verified')) &&
              (lockedFilter === 'all' || row.locked === (lockedFilter === 'locked'))
          )}
          search={search}
        />
      )}
    </>
  )
}
