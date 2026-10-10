import type { ColDef, ICellRendererParams } from 'ag-grid-community'
import type { FormEvent } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, RotateCw, Save, Search, Trash2, X } from 'lucide-react'
import { useId, useState } from 'react'
import { useLocation, useOutletContext } from 'react-router'

import type { AuthUser } from '../../auth'

import { Button, Feedback, IconButton, PageHeading, Select, Switch, TextField } from '../../components/ui'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { DataGrid } from '../../components/ui/DataGrid'
import { Drawer } from '../../components/ui/Drawer'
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
  const owners = useQuery(trpc.admin.users.list.queryOptions(undefined, { enabled: user.role === 'SUPERUSER' }))
  const createProject = useMutation(trpc.projects.create.mutationOptions())
  const updateProject = useMutation(trpc.projects.update.mutationOptions())
  const deleteProject = useMutation(trpc.projects.delete.mutationOptions())
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [ownerFilter, setOwnerFilter] = useState('all')
  const [editor, setEditor] = useState<{ active: boolean; id: null | string; name: string } | null>(null)
  const [deleteId, setDeleteId] = useState<null | string>(null)
  const [selectedOwner, setSelectedOwner] = useState(user.id)
  const [busy, setBusy] = useState(false)
  const { setError, setNotice } = notificationFeedback
  const superuser = user.role === 'SUPERUSER'
  const filtered =
    projects.data?.filter(
      (project) =>
        `${project.name} ${project.ownerName}`.toLowerCase().includes(search.trim().toLowerCase()) &&
        (status === 'all' || project.active === (status === 'active')) &&
        (ownerFilter === 'all' || project.ownerId === ownerFilter)
    ) ?? []

  async function saveProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor) return
    const current = editor
    await runAsyncAction(
      async () => {
        if (current.id) {
          await updateProject.mutateAsync({
            active: current.active,
            id: current.id,
            name: current.name,
            ...(superuser ? { ownerId: selectedOwner } : {})
          })
        } else {
          await createProject.mutateAsync({ name: current.name, ownerId: superuser ? selectedOwner : user.id })
        }
        setEditor(null)
        await queryClient.invalidateQueries({ queryKey: trpc.projects.list.queryKey() })
        setNotice(current.id ? 'Project updated.' : 'Project created.')
      },
      { setBusy, setError, setNotice }
    )
  }

  async function removeProject(id: string) {
    await runAsyncAction(
      async () => {
        await deleteProject.mutateAsync({ id })
        setDeleteId(null)
        await queryClient.invalidateQueries({ queryKey: trpc.projects.list.queryKey() })
        setNotice('Project deleted.')
      },
      { setBusy, setError, setNotice }
    )
  }

  type ProjectRow = NonNullable<typeof projects.data>[number]
  const columns: ColDef<ProjectRow>[] = [
    { field: 'name', minWidth: 220 },
    { field: 'ownerName', headerName: 'Owner name', minWidth: 200 },
    {
      cellDataType: false,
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
                icon={Pencil}
                label={`Edit ${data.name}`}
                onClick={() => {
                  setError('')
                  setNotice('')
                  setDeleteId(null)
                  setSelectedOwner(data.ownerId)
                  setEditor({ active: data.active, id: data.id, name: data.name })
                }}
              />
              <IconButton
                className="text-danger"
                disabled={busy || editor !== null}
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
      pinned: 'right',
      sortable: false,
      width: 180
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
          enabled={administrator}
          footer={
            <>
              <Button disabled={busy} icon={X} onClick={() => setEditor(null)} variant="secondary">
                Cancel
              </Button>
              <Button disabled={!editor.name.trim()} form={formId} icon={Save} loading={busy} type="submit">
                {editor.id ? 'Save changes' : 'Create project'}
              </Button>
            </>
          }
          onClose={() => {
            setEditor(null)
            setError('')
          }}
          returnFocusLabel={
            editor.id ? `Edit ${projects.data?.find((project) => project.id === editor.id)?.name}` : 'New project'
          }
          title={editor.id ? 'Edit project' : 'New project'}
        >
          <form
            className={administrator ? 'grid gap-5' : 'my-6 grid gap-5 border-y border-border-subtle py-6'}
            id={formId}
            onSubmit={saveProject}
          >
            {!administrator && (
              <h2 className="text-lead font-semibold">{editor.id ? 'Edit project' : 'New project'}</h2>
            )}
            <TextField
              autoFocus
              disabled={busy}
              label="Project name"
              maxLength={120}
              onChange={(event) => setEditor({ ...editor, name: event.target.value })}
              required
              value={editor.name}
            />
            {superuser && (
              <div className="grid gap-2">
                <Select
                  disabled={busy || owners.isPending}
                  label="Owner"
                  onValueChange={setSelectedOwner}
                  options={[
                    { label: 'Me', value: user.id },
                    ...(owners.data
                      ?.filter((owner) => owner.id !== user.id)
                      .map((owner) => ({
                        label: `${owner.firstName} ${owner.lastName} (${owner.email})`,
                        value: owner.id
                      })) ?? [])
                  ]}
                  value={selectedOwner}
                />
                {owners.isError && <Feedback>Unable to load project owners.</Feedback>}
              </div>
            )}
            {editor.id && (
              <Switch
                checked={editor.active}
                disabled={busy}
                label="Active"
                onCheckedChange={(active) => setEditor({ ...editor, active })}
              />
            )}
            {!administrator && (
              <div className="flex flex-wrap gap-3">
                <Button disabled={!editor.name.trim()} icon={Save} loading={busy} type="submit">
                  {editor.id ? 'Save changes' : 'Create project'}
                </Button>
                <Button
                  disabled={busy}
                  icon={X}
                  onClick={() => {
                    setEditor(null)
                    setError('')
                  }}
                  variant="secondary"
                >
                  Cancel
                </Button>
              </div>
            )}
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
            setSelectedOwner(user.id)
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
            label="Owner"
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
