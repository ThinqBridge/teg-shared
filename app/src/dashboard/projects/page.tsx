import type { ColDef, ICellRendererParams } from 'ag-grid-community'
import type { FormEvent } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Eye, Pencil, Plus, RotateCw, Save, Search, Trash2, X } from 'lucide-react'
import { useId, useState } from 'react'
import { useLocation, useOutletContext } from 'react-router'

import type { AuthUser } from '../../auth'

import { Button, Feedback, IconButton, PageHeading, Select, Switch, Tabs, TextField } from '../../components/ui'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { DataGrid } from '../../components/ui/DataGrid'
import { Drawer } from '../../components/ui/Drawer'
import { MetadataFields } from '../../components/ui/MetadataFields'
import { useTRPC } from '../../trpc'
import { runAsyncAction } from '../../utils/async'
import { notificationFeedback } from '../../utils/notifications'

export default function ProjectsPage() {
  const formId = useId()
  const administrator = useLocation().pathname.startsWith('/dashboard/admin')
  const user = useOutletContext<AuthUser>()
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const projects = useQuery(trpc.projects.list.queryOptions())
  const createProject = useMutation(trpc.projects.create.mutationOptions())
  const updateProject = useMutation(trpc.projects.update.mutationOptions())
  const deleteProject = useMutation(trpc.projects.delete.mutationOptions())
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [ownerFilter, setOwnerFilter] = useState('all')
  const [editor, setEditor] = useState<{ active: boolean; id: null | string; name: string } | null>(null)
  const [projectTab, setProjectTab] = useState('profile')
  const [deleteId, setDeleteId] = useState<null | string>(null)
  const [projectMembers, setProjectMembers] = useState<{ role: 'OWNER' | 'USER'; userId: string }[]>([
    { role: 'OWNER', userId: user.id }
  ])
  const [busy, setBusy] = useState(false)
  const { setError, setNotice } = notificationFeedback
  const superuser = user.role === 'SUPERUSER'
  const canManage = !editor?.id || Boolean(projects.data?.find((entry) => entry.id === editor.id)?.canManage)
  const details = useQuery(
    trpc.projects.details.queryOptions({ id: editor?.id ?? '' }, { enabled: Boolean(editor?.id), retry: false })
  )
  const owners = useQuery(
    trpc.projects.memberOptions.queryOptions(
      { ...(editor?.id ? { projectId: editor.id } : {}) },
      { enabled: superuser || (Boolean(editor?.id) && canManage) }
    )
  )
  const filtered =
    projects.data?.filter(
      (project) =>
        `${project.name} ${project.members.map((member) => member.name).join(' ')}`
          .toLowerCase()
          .includes(search.trim().toLowerCase()) &&
        (status === 'all' || project.active === (status === 'active')) &&
        (ownerFilter === 'all' || project.members.some((member) => member.userId === ownerFilter))
    ) ?? []

  async function saveProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor || !canManage) return
    const current = editor
    await runAsyncAction(
      async () => {
        if (current.id) {
          await updateProject.mutateAsync({
            active: current.active,
            id: current.id,
            members: projectMembers,
            name: current.name
          })
        } else {
          await createProject.mutateAsync({ name: current.name, ...(superuser ? { members: projectMembers } : {}) })
        }
        setEditor(null)
        await queryClient.invalidateQueries({ queryKey: trpc.projects.list.queryKey() })
        const members = superuser || current.id ? projectMembers.length : 1
        setNotice(
          <>
            <strong>{current.name.trim()}</strong>{' '}
            <span className="font-normal">
              project {current.id ? 'updated' : 'created'} with {members === 1 ? 'one member' : `${members} members`}.
            </span>
          </>
        )
      },
      { setBusy, setError, setNotice }
    )
  }

  async function removeProject(id: string) {
    const current = projects.data?.find((project) => project.id === id)
    await runAsyncAction(
      async () => {
        await deleteProject.mutateAsync({ id })
        setDeleteId(null)
        await queryClient.invalidateQueries({ queryKey: trpc.projects.list.queryKey() })
        setNotice(
          <>
            <strong>{current?.name ?? 'Project'}</strong>{' '}
            <span className="font-normal">project was removed from the active project list.</span>
          </>
        )
      },
      { setBusy, setError, setNotice }
    )
  }

  type ProjectRow = NonNullable<typeof projects.data>[number]
  const columns: ColDef<ProjectRow>[] = [
    { field: 'name', minWidth: 220 },
    {
      headerName: 'Owners',
      minWidth: 200,
      valueGetter: ({ data }) =>
        data?.members
          .filter((member) => member.role === 'OWNER')
          .map((member) => member.name)
          .join(', ') ?? ''
    },
    { headerName: 'Members', minWidth: 120, valueGetter: ({ data }) => data?.members.length ?? 0 },
    {
      cellDataType: false,
      cellRenderer: ({ value }: ICellRendererParams<ProjectRow, boolean>) => (
        <span
          aria-label={value ? 'Active project' : 'Inactive project'}
          role="img"
          title={value ? 'Active' : 'Inactive'}
        >
          {value ? (
            <Check aria-hidden className="text-success" size={18} strokeWidth={3} />
          ) : (
            <X aria-hidden className="text-text-tertiary" size={18} />
          )}
        </span>
      ),
      field: 'active',
      headerName: 'Status',
      valueFormatter: ({ value }) => (value ? 'Active' : 'Inactive')
    },
    {
      field: 'updatedAt',
      headerName: 'Updated',
      valueFormatter: ({ value }) => (value ? new Date(value).toLocaleDateString() : '')
    },
    {
      cellRenderer: ({ data }: ICellRendererParams<ProjectRow>) =>
        data ? (
          <div className="flex h-full items-center gap-1">
            <>
              <IconButton
                disabled={busy || editor !== null}
                icon={data.canManage ? Pencil : Eye}
                label={`${data.canManage ? 'Edit' : 'View'} ${data.name}`}
                onClick={() => {
                  setError('')
                  setNotice('')
                  setDeleteId(null)
                  setProjectTab('profile')
                  setProjectMembers(data.members.map((member) => ({ role: member.role, userId: member.userId })))
                  setEditor({ active: data.active, id: data.id, name: data.name })
                }}
              />
              <IconButton
                className="text-danger"
                disabled={busy || editor !== null || !data.canManage}
                icon={Trash2}
                label={`Delete ${data.name}`}
                onClick={() => setDeleteId(data.id)}
              />
            </>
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
      <div className={`${administrator ? 'mb-4' : 'mb-8'} flex flex-wrap items-start justify-between gap-4`}>
        {administrator ? <h1 className="text-lead font-semibold">Projects</h1> : <PageHeading title="Projects" />}
      </div>
      {superuser && !administrator && <p className="mb-6 text-small text-text-secondary">All owners</p>}
      {editor && (
        <Drawer
          disabled={busy}
          footer={
            <>
              <Button disabled={busy} icon={X} onClick={() => setEditor(null)} variant="secondary">
                Cancel
              </Button>
              {canManage && projectTab !== 'information' && (
                <Button
                  disabled={
                    !editor.name.trim() ||
                    ((superuser || Boolean(editor.id)) &&
                      (!projectMembers.some((member) => member.role === 'OWNER') ||
                        projectMembers.some((member) => !member.userId)))
                  }
                  form={formId}
                  icon={Save}
                  loading={busy}
                  type="submit"
                >
                  {editor.id ? 'Save changes' : 'Create project'}
                </Button>
              )}
            </>
          }
          onClose={() => {
            setEditor(null)
            setError('')
          }}
          returnFocusLabel={
            editor.id
              ? `${canManage ? 'Edit' : 'View'} ${projects.data?.find((project) => project.id === editor.id)?.name}`
              : 'New project'
          }
          title={editor.id ? (canManage ? 'Edit project' : 'Project details') : 'New project'}
        >
          <form className="grid gap-5" id={formId} onSubmit={saveProject}>
            <Tabs
              disabled={busy}
              items={[
                {
                  content: (
                    <div className="grid gap-5">
                      <TextField
                        autoFocus
                        disabled={busy || !canManage}
                        label="Project name"
                        maxLength={120}
                        onChange={(event) => setEditor({ ...editor, name: event.target.value })}
                        required
                        value={editor.name}
                      />
                      {editor.id && (
                        <Switch
                          checked={editor.active}
                          disabled={busy || !canManage}
                          label="Active"
                          onCheckedChange={(active) => setEditor({ ...editor, active })}
                        />
                      )}
                    </div>
                  ),
                  label: 'Profile',
                  value: 'profile'
                },
                {
                  content: (
                    <section aria-label="Project members" className="grid gap-5">
                      {projectMembers.map((member, index) => (
                        <div className="grid gap-4 border-b border-border-subtle pb-5" key={index}>
                          <div className="grid grid-cols-[minmax(0,1fr)_44px] items-end gap-3">
                            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_140px]">
                              <Select
                                disabled={busy || !canManage || (!superuser && !editor.id) || owners.isPending}
                                label={`Member ${index + 1}`}
                                onValueChange={(userId) =>
                                  setProjectMembers(
                                    projectMembers.map((entry, position) =>
                                      position === index ? { ...entry, userId } : entry
                                    )
                                  )
                                }
                                options={(
                                  owners.data ??
                                  projects.data
                                    ?.find((entry) => entry.id === editor.id)
                                    ?.members.map((entry) => ({
                                      email: entry.email,
                                      firstName: entry.name,
                                      id: entry.userId,
                                      lastName: ''
                                    })) ?? [{ email: user.email, firstName: user.name, id: user.id, lastName: '' }]
                                )
                                  .filter(
                                    (candidate) =>
                                      candidate.id === member.userId ||
                                      !projectMembers.some((entry) => entry.userId === candidate.id)
                                  )
                                  .map((candidate) => ({
                                    label: `${candidate.firstName} ${candidate.lastName} (${candidate.email})`,
                                    value: candidate.id
                                  }))}
                                value={member.userId}
                              />
                              <Select
                                disabled={busy || !canManage || (!superuser && !editor.id)}
                                label={`Member ${index + 1} role`}
                                onValueChange={(role) =>
                                  setProjectMembers(
                                    projectMembers.map((entry, position) =>
                                      position === index
                                        ? { ...entry, role: role === 'OWNER' ? 'OWNER' : 'USER' }
                                        : entry
                                    )
                                  )
                                }
                                options={[
                                  { label: 'Owner', value: 'OWNER' },
                                  { label: 'User', value: 'USER' }
                                ]}
                                value={member.role}
                              />
                            </div>
                            <IconButton
                              disabled={busy || !canManage || (!superuser && !editor.id) || projectMembers.length === 1}
                              icon={X}
                              label={`Remove member ${index + 1}`}
                              onClick={() =>
                                setProjectMembers(projectMembers.filter((_, position) => position !== index))
                              }
                            />
                          </div>
                          {editor.id &&
                            (() => {
                              const saved = details.data?.members.find((entry) => entry.userId === member.userId)
                              return saved ? (
                                <MetadataFields
                                  title="Membership details"
                                  values={{
                                    createdAt: saved.createdAt,
                                    email: saved.email,
                                    invitedByEmail: saved.invitedBy?.email ?? null,
                                    invitedById: saved.invitedById,
                                    invitedByName: saved.invitedBy?.name ?? null,
                                    joinedAt: saved.joinedAt,
                                    membershipId: saved.id,
                                    name: saved.name,
                                    projectId: saved.projectId,
                                    savedRole: saved.role,
                                    updatedAt: saved.updatedAt,
                                    userId: saved.userId
                                  }}
                                />
                              ) : null
                            })()}
                        </div>
                      ))}
                      {canManage && (superuser || editor.id) && (
                        <Button
                          className="justify-self-start"
                          disabled={busy || projectMembers.length >= 100}
                          icon={Plus}
                          onClick={() => setProjectMembers([...projectMembers, { role: 'USER', userId: '' }])}
                          variant="secondary"
                        >
                          Add member
                        </Button>
                      )}
                      {!projectMembers.some((member) => member.role === 'OWNER') && (
                        <Feedback>A project needs at least one owner.</Feedback>
                      )}
                      {canManage && owners.isError && <Feedback>Unable to load project members.</Feedback>}
                      {editor.id && details.isPending && (
                        <Feedback variant="info">Loading membership details...</Feedback>
                      )}
                      {editor.id && details.isError && <Feedback>Unable to load membership details.</Feedback>}
                    </section>
                  ),
                  label: 'Members',
                  value: 'members'
                },
                ...(editor.id
                  ? [
                      {
                        content: details.isPending ? (
                          <Feedback variant="info">Loading project details...</Feedback>
                        ) : details.isError ? (
                          <div className="grid gap-3">
                            <Feedback>Unable to load project details.</Feedback>
                            <Button icon={RotateCw} onClick={() => void details.refetch()} variant="secondary">
                              Try again
                            </Button>
                          </div>
                        ) : details.data ? (
                          <MetadataFields
                            title="Project details"
                            values={{
                              active: details.data.project.active,
                              createdAt: details.data.project.createdAt,
                              createdByEmail: details.data.project.createdBy?.email ?? null,
                              createdById: details.data.project.createdById,
                              createdByName: details.data.project.createdBy?.name ?? null,
                              deletedAt: details.data.project.deletedAt,
                              deletedByEmail: details.data.project.deletedBy?.email ?? null,
                              deletedById: details.data.project.deletedById,
                              deletedByName: details.data.project.deletedBy?.name ?? null,
                              id: details.data.project.id,
                              memberCount: details.data.members.length,
                              name: details.data.project.name,
                              updatedAt: details.data.project.updatedAt,
                              updatedByEmail: details.data.project.updatedBy?.email ?? null,
                              updatedById: details.data.project.updatedById,
                              updatedByName: details.data.project.updatedBy?.name ?? null
                            }}
                          />
                        ) : null,
                        label: 'Information',
                        value: 'information'
                      }
                    ]
                  : [])
              ]}
              label="Project details"
              onValueChange={setProjectTab}
              value={projectTab}
            />
          </form>
        </Drawer>
      )}
      {deleteId && (
        <ConfirmDialog
          busy={busy}
          message={`Delete ${projects.data?.find((project) => project.id === deleteId)?.name}? The project will be removed from the list and its audit history retained.`}
          onCancel={() => setDeleteId(null)}
          onConfirm={() => void removeProject(deleteId)}
          returnFocusLabel={`Delete ${projects.data?.find((project) => project.id === deleteId)?.name}`}
          title="Delete project"
        />
      )}
      <div
        className={`${administrator ? 'mb-4' : 'my-6'} grid grid-cols-1 items-end gap-x-6 gap-y-3 sm:grid-cols-2 ${superuser ? 'xl:grid-cols-[auto_minmax(180px,1fr)_160px_220px_auto]' : 'lg:grid-cols-[auto_minmax(0,1fr)_160px_auto]'}`}
      >
        <Button
          disabled={busy || editor !== null}
          icon={Plus}
          onClick={() => {
            setError('')
            setNotice('')
            setDeleteId(null)
            setProjectTab('profile')
            setProjectMembers([{ role: 'OWNER', userId: user.id }])
            setEditor({ active: true, id: null, name: '' })
          }}
        >
          New project
        </Button>
        <div className="relative">
          <TextField
            className="pr-11"
            label="Search projects"
            onChange={(event) => setSearch(event.target.value)}
            type="search"
            value={search}
          />
          <Search aria-hidden className="pointer-events-none absolute right-4 bottom-4 text-text-secondary" size={18} />
        </div>
        <Select
          label="Status"
          onValueChange={setStatus}
          options={[
            { label: '', value: 'all' },
            { label: 'Active', value: 'active' },
            { label: 'Inactive', value: 'inactive' }
          ]}
          value={status}
        />
        {superuser && (
          <Select
            label="Member"
            onValueChange={setOwnerFilter}
            options={[
              { label: '', value: 'all' },
              ...(owners.data?.map((owner) => ({
                label: `${owner.firstName} ${owner.lastName} (${owner.email})`,
                value: owner.id
              })) ?? [])
            ]}
            value={ownerFilter}
          />
        )}
        <IconButton
          className="size-13 min-h-13"
          disabled={!search && status === 'all' && ownerFilter === 'all'}
          icon={RotateCw}
          label="Reset project filters"
          onClick={() => {
            setSearch('')
            setStatus('all')
            setOwnerFilter('all')
          }}
        />
      </div>
      {projects.isPending ? (
        <Feedback variant="info">Loading projects...</Feedback>
      ) : projects.isError ? (
        <div>
          <Feedback>Unable to load projects.</Feedback>
          <Button className="mt-3" icon={RotateCw} onClick={() => void projects.refetch()} variant="secondary">
            Try again
          </Button>
        </div>
      ) : (
        <DataGrid columns={columns} rows={filtered} />
      )}
    </>
  )
}
