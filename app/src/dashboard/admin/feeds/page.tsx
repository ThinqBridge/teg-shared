import type { ColDef, ICellRendererParams } from 'ag-grid-community'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Info, Pencil, Plus, RotateCw, RotateCwClock, Save, Trash2, X } from 'lucide-react'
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

type FeedDraft = { active: boolean; id: null | string; name: string; rss: string }

const emptyFeed: FeedDraft = { active: true, id: null, name: '', rss: '' }

export default function AdministratorFeedsPage() {
  const formId = useId()
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const feeds = useQuery(trpc.feeds.list.queryOptions(undefined, { refetchInterval: 5000, retry: false }))
  const createFeed = useMutation(trpc.feeds.create.mutationOptions())
  const updateFeed = useMutation(trpc.feeds.update.mutationOptions())
  const deleteFeed = useMutation(trpc.feeds.delete.mutationOptions())
  const extractFeed = useMutation(trpc.feeds.extract.mutationOptions())
  type FeedRow = NonNullable<typeof feeds.data>[number]
  const {
    control,
    formState: { errors },
    handleSubmit,
    register,
    reset
  } = useForm<FeedDraft>({ defaultValues: emptyFeed })
  const [editor, setEditor] = useState<FeedDraft | null>(null)
  const [deleting, setDeleting] = useState<FeedRow | null>(null)
  const [feedTab, setFeedTab] = useState('profile')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [busy, setBusy] = useState(false)
  const { setError, setNotice } = notificationFeedback
  const details = useQuery(
    trpc.feeds.details.queryOptions(
      { id: editor?.id ?? '' },
      { enabled: Boolean(editor?.id), refetchInterval: 5000, retry: false }
    )
  )

  useEffect(() => {
    if (editor) reset(editor)
  }, [editor, reset])

  async function refreshFeeds() {
    await queryClient.invalidateQueries({ queryKey: trpc.feeds.list.queryKey() })
  }

  async function saveFeed(values: FeedDraft) {
    if (!editor) return
    const id = editor.id
    await runAsyncAction(
      async () => {
        if (id) await updateFeed.mutateAsync({ active: values.active, id, name: values.name, rss: values.rss })
        else await createFeed.mutateAsync({ name: values.name, rss: values.rss })
        setEditor(null)
        await refreshFeeds()
        if (id) await queryClient.invalidateQueries({ queryKey: trpc.feeds.details.queryKey({ id }) })
        setNotice(
          id ? 'Feed updated.' : 'Feed created.',
          id ? `${values.name.trim()} (${values.rss.trim()})` : 'Link discovery and article extraction are queued.'
        )
      },
      { setBusy, setError, setNotice }
    )
  }

  async function removeFeed() {
    if (!deleting) return
    const current = deleting
    await runAsyncAction(
      async () => {
        await deleteFeed.mutateAsync({ id: current.id })
        setDeleting(null)
        await refreshFeeds()
        setNotice('Feed deleted.', `${current.name} was removed from the feed list.`)
      },
      { setBusy, setError, setNotice }
    )
  }

  async function startExtraction(feed: FeedRow) {
    await runAsyncAction(
      async () => {
        const result = await extractFeed.mutateAsync({ id: feed.id })
        setNotice(result.alreadyRunning ? 'Feed extraction already running.' : 'Feed extraction started.', feed.name)
        await refreshFeeds()
      },
      { setBusy, setError, setNotice }
    )
  }

  const columns: ColDef<FeedRow>[] = [
    { field: 'name', minWidth: 200 },
    { field: 'rss', headerName: 'RSS URL', minWidth: 280 },
    { field: 'linkCount', headerName: 'Links', minWidth: 100 },
    {
      cellDataType: false,
      cellRenderer: ({ value }: ICellRendererParams<FeedRow, boolean>) => (
        <span aria-label={value ? 'Active feed' : 'Inactive feed'} role="img" title={value ? 'Active' : 'Inactive'}>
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
    { field: 'attempts', minWidth: 120 },
    {
      field: 'lastAttempt',
      headerName: 'Last attempt',
      valueFormatter: ({ value }) => (value ? new Date(value).toLocaleString() : 'Never')
    },
    {
      field: 'updatedAt',
      headerName: 'Updated',
      valueFormatter: ({ value }) => (value ? new Date(value).toLocaleDateString() : '')
    },
    {
      cellRenderer: ({ data }: ICellRendererParams<FeedRow>) =>
        data ? (
          <div className="flex h-full items-center gap-1">
            <IconButton
              disabled={busy || editor !== null || !data.active}
              icon={RotateCwClock}
              label={`Extract ${data.name}`}
              onClick={() => void startExtraction(data)}
            />
            <IconButton
              disabled={busy || editor !== null}
              icon={Pencil}
              label={`Edit ${data.name}`}
              onClick={() => {
                setError('')
                setNotice('')
                setDeleting(null)
                setFeedTab('profile')
                setEditor({ active: data.active, id: data.id, name: data.name, rss: data.rss })
              }}
            />
            <IconButton
              className="text-danger"
              disabled={busy || editor !== null}
              icon={Trash2}
              label={`Delete ${data.name}`}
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
      <h1 className="mb-4 text-lead font-semibold">Feeds</h1>
      {editor && (
        <Drawer
          disabled={busy}
          footer={
            <>
              <Button disabled={busy} icon={X} onClick={() => setEditor(null)} variant="secondary">
                Cancel
              </Button>
              {feedTab === 'profile' && (
                <Button form={formId} icon={Save} loading={busy} type="submit">
                  {editor.id ? 'Save feed' : 'Create feed'}
                </Button>
              )}
            </>
          }
          onClose={() => {
            setEditor(null)
            setError('')
          }}
          returnFocusLabel={editor.id ? `Edit ${feeds.data?.find((row) => row.id === editor.id)?.name}` : 'New feed'}
          title={editor.id ? 'Edit feed' : 'New feed'}
        >
          <Tabs
            disabled={busy}
            items={[
              {
                content: (
                  <form className="grid gap-8" id={formId} onSubmit={handleSubmit(saveFeed)}>
                    <div className="border-b border-border-subtle pb-5">
                      <h3 className="text-lead font-semibold">Feed details</h3>
                      <p className="mt-1 text-small text-text-secondary">Set the feed name, source and availability.</p>
                    </div>
                    <div className="grid gap-7">
                      <TextField
                        autoFocus
                        description="A short name to recognize this feed."
                        disabled={busy}
                        error={errors.name?.message}
                        label="Feed name"
                        maxLength={120}
                        {...register('name', {
                          maxLength: { message: 'Feed name must be 120 characters or fewer.', value: 120 },
                          required: 'Enter a feed name.',
                          validate: (value) => value.trim().length > 0 || 'Enter a feed name.'
                        })}
                      />
                      <TextField
                        autoComplete="off"
                        description="The http(s) address of the RSS or Atom feed."
                        disabled={busy}
                        error={errors.rss?.message}
                        label="RSS URL"
                        maxLength={2048}
                        type="url"
                        {...register('rss', {
                          maxLength: { message: 'RSS URL must be 2048 characters or fewer.', value: 2048 },
                          pattern: { message: 'Enter a valid http(s) feed URL.', value: /^\s*https?:\/\/\S+\s*$/i },
                          required: 'Enter an RSS URL.'
                        })}
                      />
                      {editor.id && (
                        <Controller
                          control={control}
                          name="active"
                          render={({ field }) => (
                            <Switch
                              checked={field.value}
                              checkedLabel="Active"
                              description="Inactive feeds are not fetched."
                              disabled={busy}
                              error={errors.active?.message}
                              label="Active"
                              onCheckedChange={field.onChange}
                              uncheckedLabel="Inactive"
                            />
                          )}
                        />
                      )}
                    </div>
                  </form>
                ),
                icon: Pencil,
                label: 'Profile',
                value: 'profile'
              },
              ...(editor.id
                ? [
                    {
                      content: details.isPending ? (
                        <Feedback variant="info">Loading feed information...</Feedback>
                      ) : details.isError ? (
                        <>
                          <Feedback>Unable to load feed information.</Feedback>
                          <Button icon={RotateCw} onClick={() => void details.refetch()} variant="secondary">
                            Try again
                          </Button>
                        </>
                      ) : (
                        <MetadataFields
                          title="Feed"
                          values={{
                            active: details.data.active,
                            attempts: details.data.attempts,
                            createdAt: details.data.createdAt,
                            createdByEmail: details.data.createdBy?.email ?? null,
                            createdById: details.data.createdById,
                            createdByName: details.data.createdBy?.name ?? null,
                            id: details.data.id,
                            lastAttempt: details.data.lastAttempt,
                            lastError: details.data.lastError,
                            lastSuccessAt: details.data.lastSuccessAt,
                            linkCount: details.data.linkCount,
                            name: details.data.name,
                            rss: details.data.rss,
                            updatedAt: details.data.updatedAt,
                            updatedByEmail: details.data.updatedBy?.email ?? null,
                            updatedById: details.data.updatedById,
                            updatedByName: details.data.updatedBy?.name ?? null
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
            label="Feed details"
            onValueChange={setFeedTab}
            value={feedTab}
          />
        </Drawer>
      )}
      {deleting && (
        <ConfirmDialog
          busy={busy}
          message={`Delete ${deleting.name}? It will be removed from the feed list.`}
          onCancel={() => setDeleting(null)}
          onConfirm={() => void removeFeed()}
          returnFocusLabel={`Delete ${deleting.name}`}
          title="Delete feed"
        />
      )}
      <div className="mb-4 grid grid-cols-1 items-end gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-[auto_minmax(180px,1fr)_180px_auto]">
        <Button
          disabled={busy || editor !== null}
          icon={Plus}
          onClick={() => {
            setDeleting(null)
            setFeedTab('profile')
            setEditor(emptyFeed)
          }}
        >
          New feed
        </Button>
        <TextField
          label="Search feeds"
          onChange={(event) => setSearch(event.target.value)}
          type="search"
          value={search}
        />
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
        <IconButton
          className="size-13 min-h-13"
          disabled={!search && status === 'all'}
          icon={RotateCw}
          label="Reset feed filters"
          onClick={() => {
            setSearch('')
            setStatus('all')
          }}
        />
      </div>
      {feeds.isPending ? (
        <Feedback variant="info">Loading feeds...</Feedback>
      ) : feeds.isError ? (
        <>
          <Feedback>{feeds.error.message}</Feedback>
          <Button className="mt-3" icon={RotateCw} onClick={() => void feeds.refetch()} variant="secondary">
            Try again
          </Button>
        </>
      ) : (
        <DataGrid
          columns={columns}
          rows={feeds.data.filter((row) => status === 'all' || row.active === (status === 'active'))}
          search={search}
        />
      )}
    </>
  )
}
