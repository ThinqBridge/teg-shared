import type { ColDef, ICellRendererParams } from 'ag-grid-community'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Info, Link2, Pencil, Plus, RotateCw, Save, Trash2, X } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'

import { Button, Feedback, IconButton, Select, Switch, Tabs, TextField } from '../../../components/ui'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog'
import { DataGrid } from '../../../components/ui/DataGrid'
import { Drawer } from '../../../components/ui/Drawer'
import { MetadataFields } from '../../../components/ui/MetadataFields'
import { useTRPC } from '../../../trpc'
import { runAsyncAction } from '../../../utils/async'
import { notificationFeedback } from '../../../utils/notifications'

type LinkDraft = {
  active: boolean
  feedId: string
  id: null | string
  status: 'DONE' | 'FAILED' | 'PENDING'
  url: string
}

const emptyLink: LinkDraft = { active: true, feedId: '', id: null, status: 'PENDING', url: '' }
const statusOptions = [
  { label: 'Pending', value: 'PENDING' },
  { label: 'Done', value: 'DONE' },
  { label: 'Failed', value: 'FAILED' }
]

export default function AdministratorLinksPage() {
  const formId = useId()
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const links = useQuery(trpc.links.list.queryOptions(undefined, { refetchInterval: 5000, retry: false }))
  const feeds = useQuery(trpc.feeds.list.queryOptions(undefined, { retry: false }))
  const createLink = useMutation(trpc.links.create.mutationOptions())
  const updateLink = useMutation(trpc.links.update.mutationOptions())
  const deleteLink = useMutation(trpc.links.delete.mutationOptions())
  type LinkRow = NonNullable<typeof links.data>[number]
  const {
    control,
    formState: { errors },
    handleSubmit,
    register,
    reset
  } = useForm<LinkDraft>({ defaultValues: emptyLink })
  const [editor, setEditor] = useState<LinkDraft | null>(null)
  const [deleting, setDeleting] = useState<LinkRow | null>(null)
  const [linkTab, setLinkTab] = useState('profile')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [activeFilter, setActiveFilter] = useState('all')
  const [feedFilter, setFeedFilter] = useState('all')
  const [busy, setBusy] = useState(false)
  const { setError, setNotice } = notificationFeedback
  const details = useQuery(
    trpc.links.details.queryOptions(
      { id: editor?.id ?? '' },
      { enabled: Boolean(editor?.id), refetchInterval: 5000, retry: false }
    )
  )

  useEffect(() => {
    if (editor) reset(editor)
  }, [editor, reset])

  async function refreshLinks() {
    await queryClient.invalidateQueries({ queryKey: trpc.links.list.queryKey() })
  }

  async function saveLink(values: LinkDraft) {
    if (!editor) return
    const id = editor.id
    await runAsyncAction(
      async () => {
        if (id) {
          await updateLink.mutateAsync({
            active: values.active,
            feedId: values.feedId || null,
            id,
            status: values.status,
            url: values.url
          })
        } else {
          await createLink.mutateAsync({ feedId: values.feedId || null, url: values.url })
        }
        setEditor(null)
        await refreshLinks()
        if (id) await queryClient.invalidateQueries({ queryKey: trpc.links.details.queryKey({ id }) })
        setNotice(id ? 'Link updated.' : 'Link created.', values.url.trim())
      },
      { setBusy, setError, setNotice }
    )
  }

  async function removeLink() {
    if (!deleting) return
    const current = deleting
    await runAsyncAction(
      async () => {
        await deleteLink.mutateAsync({ id: current.id })
        setDeleting(null)
        await refreshLinks()
        setNotice('Link deleted.', `${current.url} was removed from the link list.`)
      },
      { setBusy, setError, setNotice }
    )
  }

  const columns: ColDef<LinkRow>[] = [
    { field: 'url', minWidth: 280 },
    {
      field: 'feed.name',
      headerName: 'Feed',
      minWidth: 180,
      valueGetter: ({ data }) => data?.feed?.name ?? 'Unassigned'
    },
    { field: 'status', minWidth: 140 },
    {
      cellDataType: false,
      cellRenderer: ({ value }: ICellRendererParams<LinkRow, boolean>) => (
        <span aria-label={value ? 'Active link' : 'Inactive link'} role="img" title={value ? 'Active' : 'Inactive'}>
          {value ? (
            <Check aria-hidden className="text-success" size={18} strokeWidth={3} />
          ) : (
            <X aria-hidden className="text-text-tertiary" size={18} />
          )}
        </span>
      ),
      field: 'active',
      headerName: 'Active',
      valueFormatter: ({ value }) => (value ? 'Active' : 'Inactive')
    },
    { field: 'attempts', minWidth: 120 },
    { field: 'lastError', headerName: 'Extraction error', minWidth: 220 },
    {
      field: 'lastAttempt',
      headerName: 'Last attempt',
      valueFormatter: ({ value }) => (value ? new Date(value).toLocaleString() : 'Never')
    },
    {
      cellRenderer: ({ data }: ICellRendererParams<LinkRow>) =>
        data ? (
          <div className="flex h-full items-center gap-1">
            <IconButton
              disabled={busy || editor !== null}
              icon={Pencil}
              label={`Edit ${data.url}`}
              onClick={() => {
                setError('')
                setNotice('')
                setDeleting(null)
                setLinkTab('profile')
                setEditor({
                  active: data.active,
                  feedId: data.feedId ?? '',
                  id: data.id,
                  status: data.status,
                  url: data.url
                })
              }}
            />
            <IconButton
              className="text-danger"
              disabled={busy || editor !== null}
              icon={Trash2}
              label={`Delete ${data.url}`}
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
      <h1 className="mb-4 text-lead font-semibold">Links</h1>
      {editor && (
        <Drawer
          disabled={busy}
          footer={
            <>
              <Button disabled={busy} icon={X} onClick={() => setEditor(null)} variant="secondary">
                Cancel
              </Button>
              {linkTab === 'profile' && (
                <Button form={formId} icon={Save} loading={busy} type="submit">
                  {editor.id ? 'Save link' : 'Create link'}
                </Button>
              )}
            </>
          }
          onClose={() => {
            setEditor(null)
            setError('')
          }}
          returnFocusLabel={editor.id ? `Edit ${editor.url}` : 'New link'}
          title={editor.id ? 'Edit link' : 'New link'}
        >
          <Tabs
            disabled={busy}
            items={[
              {
                content: (
                  <form className="grid gap-8" id={formId} onSubmit={handleSubmit(saveLink)}>
                    <div className="border-b border-border-subtle pb-5">
                      <h3 className="text-lead font-semibold">Link details</h3>
                      <p className="mt-1 text-small text-text-secondary">Set the URL, feed and processing state.</p>
                    </div>
                    <div className="grid gap-7">
                      <TextField
                        autoComplete="off"
                        autoFocus
                        description="The http(s) address to track."
                        disabled={busy}
                        error={errors.url?.message}
                        label="URL"
                        maxLength={2048}
                        type="url"
                        {...register('url', {
                          maxLength: { message: 'URL must be 2048 characters or fewer.', value: 2048 },
                          pattern: { message: 'Enter a valid http(s) URL.', value: /^\s*https?:\/\/\S+\s*$/i },
                          required: 'Enter a URL.'
                        })}
                      />
                      <Controller
                        control={control}
                        name="feedId"
                        render={({ field }) => (
                          <Select
                            description="Optionally associate this link with a feed."
                            disabled={busy || feeds.isPending || feeds.isError}
                            label="Feed"
                            onValueChange={(value) => field.onChange(value === 'none' ? '' : value)}
                            options={[
                              { label: 'Unassigned', value: 'none' },
                              ...(feeds.data ?? []).map((feed) => ({ label: feed.name, value: feed.id }))
                            ]}
                            value={field.value || 'none'}
                          />
                        )}
                      />
                      {editor.id && (
                        <>
                          <Controller
                            control={control}
                            name="status"
                            render={({ field }) => (
                              <Select
                                disabled={busy}
                                label="Processing status"
                                onValueChange={field.onChange}
                                options={statusOptions}
                                value={field.value}
                              />
                            )}
                          />
                          <Controller
                            control={control}
                            name="active"
                            render={({ field }) => (
                              <Switch
                                checked={field.value}
                                checkedLabel="Active"
                                description="Inactive links are not processed."
                                disabled={busy}
                                error={errors.active?.message}
                                label="Active"
                                onCheckedChange={field.onChange}
                                uncheckedLabel="Inactive"
                              />
                            )}
                          />
                        </>
                      )}
                    </div>
                  </form>
                ),
                icon: Link2,
                label: 'Profile',
                value: 'profile'
              },
              ...(editor.id
                ? [
                    {
                      content: details.isPending ? (
                        <Feedback variant="info">Loading link information...</Feedback>
                      ) : details.isError ? (
                        <>
                          <Feedback>Unable to load link information.</Feedback>
                          <Button icon={RotateCw} onClick={() => void details.refetch()} variant="secondary">
                            Try again
                          </Button>
                        </>
                      ) : (
                        <MetadataFields
                          title="Link"
                          values={{
                            active: details.data.active,
                            attempts: details.data.attempts,
                            createdAt: details.data.createdAt,
                            createdByEmail: details.data.createdBy?.email ?? null,
                            createdById: details.data.createdById,
                            createdByName: details.data.createdBy?.name ?? null,
                            feed: details.data.feed?.name ?? 'Unassigned',
                            feedId: details.data.feedId,
                            id: details.data.id,
                            lastAttempt: details.data.lastAttempt,
                            lastError: details.data.lastError,
                            status: details.data.status,
                            updatedAt: details.data.updatedAt,
                            updatedByEmail: details.data.updatedBy?.email ?? null,
                            updatedById: details.data.updatedById,
                            updatedByName: details.data.updatedBy?.name ?? null,
                            url: details.data.url
                          }}
                        />
                      ),
                      icon: Info,
                      label: 'Information',
                      value: 'information'
                    }
                  ]
                : [])
            ]}
            label="Link details"
            onValueChange={setLinkTab}
            value={linkTab}
          />
        </Drawer>
      )}
      {deleting && (
        <ConfirmDialog
          busy={busy}
          message={`Delete ${deleting.url}? It will be removed from the link list.`}
          onCancel={() => setDeleting(null)}
          onConfirm={() => void removeLink()}
          returnFocusLabel={`Delete ${deleting.url}`}
          title="Delete link"
        />
      )}
      <div className="mb-4 grid grid-cols-1 items-end gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-[auto_minmax(180px,1fr)_180px_180px_180px_auto]">
        <Button
          disabled={busy || editor !== null}
          icon={Plus}
          onClick={() => {
            setDeleting(null)
            setLinkTab('profile')
            setEditor(emptyLink)
          }}
        >
          New link
        </Button>
        <TextField
          label="Search links"
          onChange={(event) => setSearch(event.target.value)}
          type="search"
          value={search}
        />
        <Select
          disabled={feeds.isPending || feeds.isError}
          label="Feed"
          onValueChange={setFeedFilter}
          options={[
            { label: 'All feeds', value: 'all' },
            { label: 'Unassigned', value: 'none' },
            ...(feeds.data ?? []).map((feed) => ({ label: feed.name, value: feed.id }))
          ]}
          value={feedFilter}
        />
        <Select
          label="Processing status"
          onValueChange={setStatusFilter}
          options={[{ label: '', value: 'all' }, ...statusOptions]}
          value={statusFilter}
        />
        <Select
          label="Active state"
          onValueChange={setActiveFilter}
          options={[
            { label: '', value: 'all' },
            { label: 'Active', value: 'active' },
            { label: 'Inactive', value: 'inactive' }
          ]}
          value={activeFilter}
        />
        <IconButton
          className="size-13 min-h-13"
          disabled={!search && statusFilter === 'all' && activeFilter === 'all' && feedFilter === 'all'}
          icon={RotateCw}
          label="Reset link filters"
          onClick={() => {
            setSearch('')
            setStatusFilter('all')
            setActiveFilter('all')
            setFeedFilter('all')
          }}
        />
      </div>
      {feeds.isError && (
        <div className="mb-4">
          <Feedback>Unable to load feeds: {feeds.error.message}</Feedback>
          <Button className="mt-3" icon={RotateCw} onClick={() => void feeds.refetch()} variant="secondary">
            Retry loading feeds
          </Button>
        </div>
      )}
      {links.isPending ? (
        <Feedback variant="info">Loading links...</Feedback>
      ) : links.isError ? (
        <>
          <Feedback>{links.error.message}</Feedback>
          <Button className="mt-3" icon={RotateCw} onClick={() => void links.refetch()} variant="secondary">
            Try again
          </Button>
        </>
      ) : (
        <DataGrid
          columns={columns}
          rows={links.data.filter(
            (link) =>
              (feedFilter === 'all' || (feedFilter === 'none' ? link.feedId === null : link.feedId === feedFilter)) &&
              (statusFilter === 'all' || link.status === statusFilter) &&
              (activeFilter === 'all' || link.active === (activeFilter === 'active'))
          )}
          search={search}
        />
      )}
    </>
  )
}
