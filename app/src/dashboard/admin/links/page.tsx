import type { ColDef, ICellRendererParams } from 'ag-grid-community'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, Eye, Info, Link2, Pencil, Plus, RotateCw, Save, Sparkles, Trash2, X } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'

import {
  Button,
  Feedback,
  FieldHelp,
  FormLabel,
  IconButton,
  Select,
  Switch,
  Tabs,
  TextField
} from '../../../components/ui'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog'
import { DataGrid } from '../../../components/ui/DataGrid'
import { Drawer } from '../../../components/ui/Drawer'
import { MetadataFields } from '../../../components/ui/MetadataFields'
import { useTRPC } from '../../../trpc'
import { runAsyncAction } from '../../../utils/async'
import { notificationFeedback } from '../../../utils/notifications'

type ArticleForm = {
  author: string
  contentText: string
  description: string
  imageUrl: string
  language: string
  siteName: string
  title: string
}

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
  const updateArticle = useMutation(trpc.articles.update.mutationOptions())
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
  const [selectedArticleId, setSelectedArticleId] = useState<null | string>(null)
  const [drawerTab, setDrawerTab] = useState('edit-link')
  const [search, setSearch] = useState('')
  const [feedFilter, setFeedFilter] = useState('all')
  const [busy, setBusy] = useState(false)
  const { setError, setNotice } = notificationFeedback
  const details = useQuery(
    trpc.links.details.queryOptions(
      { id: editor?.id ?? '' },
      { enabled: Boolean(editor?.id), refetchInterval: 5000, retry: false }
    )
  )
  const articleId = details.data ? details.data.articleId : selectedArticleId
  const articleDetails = useQuery(
    trpc.articles.details.queryOptions({ id: articleId ?? '' }, { enabled: Boolean(articleId), retry: false })
  )
  const {
    formState: { errors: articleErrors },
    handleSubmit: handleArticleSubmit,
    register: registerArticle,
    reset: resetArticle
  } = useForm<ArticleForm>()

  useEffect(() => {
    if (editor) reset(editor)
  }, [editor, reset])

  useEffect(() => {
    if (articleDetails.data) {
      resetArticle({
        author: articleDetails.data.author ?? '',
        contentText: articleDetails.data.contentText ?? '',
        description: articleDetails.data.description ?? '',
        imageUrl: articleDetails.data.imageUrl ?? '',
        language: articleDetails.data.language ?? '',
        siteName: articleDetails.data.siteName ?? '',
        title: articleDetails.data.title
      })
    }
  }, [articleDetails.data, resetArticle])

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
        setSelectedArticleId(null)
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

  async function saveArticle(values: ArticleForm) {
    if (!articleId) return
    const id = articleId
    await runAsyncAction(
      async () => {
        await updateArticle.mutateAsync({ ...values, id })
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: trpc.links.list.queryKey() }),
          queryClient.invalidateQueries({ queryKey: trpc.articles.details.queryKey({ id }) })
        ])
        setNotice('Article updated.', values.title.trim())
      },
      { setBusy, setError, setNotice }
    )
  }

  const columns: ColDef<LinkRow>[] = [
    {
      field: 'article.title',
      headerName: 'Article',
      minWidth: 240,
      valueGetter: ({ data }) => data?.article?.title ?? 'No article'
    },
    {
      field: 'feed.name',
      headerName: 'Feed',
      minWidth: 180,
      valueGetter: ({ data }) => data?.feed?.name ?? 'Unassigned'
    },
    {
      cellRenderer: ({ data }: ICellRendererParams<LinkRow>) =>
        data ? (
          <div className="flex h-full items-center gap-1">
            <a
              aria-label={`Open ${data.url}`}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-pill text-link transition-colors hover:bg-background-subtle hover:text-link-hover focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-link"
              href={data.url}
              rel="noreferrer"
              target="_blank"
              title={`Open ${data.url}`}
            >
              <ExternalLink aria-hidden className="size-4.5" />
            </a>
            <IconButton
              disabled={busy || editor !== null}
              icon={Pencil}
              label={`Open ${data.url}`}
              onClick={() => {
                setError('')
                setNotice('')
                setDeleting(null)
                setDrawerTab('edit-link')
                setSelectedArticleId(data.articleId)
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
      <h1 className="mb-4 text-lead font-semibold">Injests</h1>
      {editor && (
        <Drawer
          disabled={busy}
          footer={
            <>
              <Button
                disabled={busy}
                icon={X}
                onClick={() => {
                  setEditor(null)
                  setSelectedArticleId(null)
                }}
                variant="secondary"
              >
                Cancel
              </Button>
              {drawerTab === 'edit-link' && (
                <Button form={formId} icon={Save} loading={busy} type="submit">
                  {editor.id ? 'Save link' : 'Create link'}
                </Button>
              )}
              {drawerTab === 'edit-article' && articleId && articleDetails.data && (
                <Button form={`${formId}-article`} icon={Save} loading={busy} type="submit">
                  Save article
                </Button>
              )}
            </>
          }
          onClose={() => {
            setEditor(null)
            setSelectedArticleId(null)
            setError('')
          }}
          returnFocusLabel={editor.id ? `Edit ${editor.url}` : 'New link'}
          title={editor.id ? `Edit link: ${editor.url}` : 'New link'}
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
                label: 'Edit Link',
                value: 'edit-link'
              },
              {
                content: !articleId ? (
                  <Feedback variant="info">
                    {editor.id
                      ? 'This link has not produced an article yet.'
                      : 'Save this link before editing its article.'}
                  </Feedback>
                ) : articleDetails.isPending ? (
                  <Feedback variant="info">Loading article information...</Feedback>
                ) : articleDetails.isError ? (
                  <>
                    <Feedback>Unable to load article information: {articleDetails.error.message}</Feedback>
                    <Button icon={RotateCw} onClick={() => void articleDetails.refetch()} variant="secondary">
                      Try again
                    </Button>
                  </>
                ) : (
                  <form className="grid gap-7" id={`${formId}-article`} onSubmit={handleArticleSubmit(saveArticle)}>
                    <div className="border-b border-border-subtle pb-5">
                      <h3 className="text-lead font-semibold">Article details</h3>
                      <p className="mt-1 text-small text-text-secondary">
                        Edit the article text and metadata. Saving does not regenerate its summary.
                      </p>
                    </div>
                    <TextField
                      autoFocus
                      disabled={busy}
                      error={articleErrors.title?.message}
                      label="Title"
                      maxLength={1000}
                      {...registerArticle('title', {
                        maxLength: { message: 'Title must be 1000 characters or fewer.', value: 1000 },
                        validate: (value) => value.trim().length > 0 || 'Enter a title.'
                      })}
                    />
                    {(
                      [
                        ['author', 'Author', 1000],
                        ['siteName', 'Publication', 1000],
                        ['language', 'Language', 100]
                      ] as const
                    ).map(([field, label, maxLength]) => (
                      <TextField
                        disabled={busy}
                        error={articleErrors[field]?.message}
                        key={field}
                        label={label}
                        maxLength={maxLength}
                        {...registerArticle(field, {
                          maxLength: {
                            message: `${label} must be ${maxLength} characters or fewer.`,
                            value: maxLength
                          }
                        })}
                      />
                    ))}
                    <TextField
                      disabled={busy}
                      error={articleErrors.imageUrl?.message}
                      label="Image URL"
                      maxLength={2048}
                      type="url"
                      {...registerArticle('imageUrl', {
                        maxLength: { message: 'Image URL must be 2048 characters or fewer.', value: 2048 },
                        pattern: { message: 'Enter a valid http(s) image URL.', value: /^https?:\/\/\S+$/i }
                      })}
                    />
                    {(
                      [
                        ['description', 'Description', 10000, 4],
                        ['contentText', 'Article text', 5000000, 16]
                      ] as const
                    ).map(([field, label, maxLength, rows]) => (
                      <div className="grid gap-2" key={field}>
                        <FormLabel htmlFor={`${formId}-article-${field}`}>{label}</FormLabel>
                        <FieldHelp error={articleErrors[field]?.message} id={`${formId}-article-${field}-message`} />
                        <textarea
                          aria-describedby={articleErrors[field] ? `${formId}-article-${field}-message` : undefined}
                          aria-invalid={Boolean(articleErrors[field])}
                          className="w-full rounded-control border border-border bg-background-elevated px-4 py-3 text-body text-text-primary outline-none focus:border-link focus:ring-3 focus:ring-link/15 disabled:opacity-50 aria-invalid:border-danger"
                          disabled={busy}
                          id={`${formId}-article-${field}`}
                          maxLength={maxLength}
                          rows={rows}
                          {...registerArticle(field, {
                            maxLength: {
                              message: `${label} must be ${maxLength} characters or fewer.`,
                              value: maxLength
                            }
                          })}
                        />
                      </div>
                    ))}
                  </form>
                ),
                icon: Pencil,
                label: 'Edit Article',
                value: 'edit-article'
              },
              {
                content: !articleId ? (
                  <Feedback variant="info">
                    {editor.id ? 'This link has not produced an article yet.' : 'Save this link to view its article.'}
                  </Feedback>
                ) : articleDetails.isPending ? (
                  <Feedback variant="info">Loading article preview...</Feedback>
                ) : articleDetails.isError ? (
                  <>
                    <Feedback>Unable to load article preview: {articleDetails.error.message}</Feedback>
                    <Button icon={RotateCw} onClick={() => void articleDetails.refetch()} variant="secondary">
                      Try again
                    </Button>
                  </>
                ) : (
                  <div className="grid gap-8 rounded-xl border border-border-subtle bg-background-elevated p-6">
                    <section className="grid gap-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-caption font-semibold uppercase tracking-[0.08em] text-link">Article</p>
                          <h2 className="mt-2 text-heading-sm font-semibold">{articleDetails.data.title}</h2>
                        </div>
                        <a
                          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border-subtle px-3 text-small font-medium text-link no-underline hover:bg-background-elevated"
                          href={articleDetails.data.link?.url ?? editor.url}
                          rel="noreferrer"
                          target="_blank"
                        >
                          Open source <ExternalLink aria-hidden size={16} />
                        </a>
                      </div>
                      {articleDetails.data.description && (
                        <p className="text-small text-text-secondary">{articleDetails.data.description}</p>
                      )}
                      {articleDetails.data.imageUrl && (
                        <img
                          alt=""
                          className="max-h-64 w-full rounded-xl object-cover"
                          loading="lazy"
                          src={articleDetails.data.imageUrl}
                        />
                      )}
                    </section>
                    {articleDetails.data.contentText ? (
                      <section className="grid gap-3 border-t border-border-subtle pt-6">
                        <h3 className="text-lead font-semibold">Article text</h3>
                        <p className="whitespace-pre-wrap text-body leading-relaxed">
                          {articleDetails.data.contentText}
                        </p>
                      </section>
                    ) : (
                      <Feedback variant="info">No article text is available.</Feedback>
                    )}
                  </div>
                ),
                icon: Eye,
                label: 'View Article',
                value: 'view-article'
              },
              {
                content: !articleId ? (
                  <Feedback variant="info">
                    {editor.id ? 'This link has not produced an article yet.' : 'Save this link to view its summary.'}
                  </Feedback>
                ) : articleDetails.isPending ? (
                  <Feedback variant="info">Loading summary...</Feedback>
                ) : articleDetails.isError ? (
                  <>
                    <Feedback>Unable to load summary: {articleDetails.error.message}</Feedback>
                    <Button icon={RotateCw} onClick={() => void articleDetails.refetch()} variant="secondary">
                      Try again
                    </Button>
                  </>
                ) : articleDetails.data.summary ? (
                  <section className="grid gap-3">
                    <h3 className="text-lead font-semibold">Summary</h3>
                    <p className="whitespace-pre-wrap text-body leading-relaxed">
                      {articleDetails.data.summary.summary}
                    </p>
                  </section>
                ) : (
                  <Feedback variant="info">No summary has been generated for this article yet.</Feedback>
                ),
                icon: Sparkles,
                label: 'Summary',
                value: 'summary'
              },
              {
                content: (
                  <div className="grid gap-8">
                    {!editor.id ? (
                      <Feedback variant="info">Save this link to view its information.</Feedback>
                    ) : details.isPending ? (
                      <Feedback variant="info">Loading link information...</Feedback>
                    ) : details.isError ? (
                      <>
                        <Feedback>Unable to load link information: {details.error.message}</Feedback>
                        <Button icon={RotateCw} onClick={() => void details.refetch()} variant="secondary">
                          Try again
                        </Button>
                      </>
                    ) : (
                      <MetadataFields
                        title="Link"
                        values={{
                          active: details.data.active,
                          article: details.data.article?.title ?? 'No article',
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
                    )}
                    {articleId &&
                      (articleDetails.isPending ? (
                        <Feedback variant="info">Loading article information...</Feedback>
                      ) : articleDetails.isError ? (
                        <Feedback>Unable to load article information: {articleDetails.error.message}</Feedback>
                      ) : (
                        <>
                          <MetadataFields
                            title="Article"
                            values={{
                              author: articleDetails.data.author,
                              contentHash: articleDetails.data.contentHash,
                              createdAt: articleDetails.data.createdAt,
                              createdBy: articleDetails.data.createdBy?.name ?? articleDetails.data.createdBy?.email,
                              createdById: articleDetails.data.createdById,
                              extractedAt: articleDetails.data.extractedAt,
                              id: articleDetails.data.id,
                              language: articleDetails.data.language,
                              publishedAt: articleDetails.data.publishedAt,
                              siteName: articleDetails.data.siteName,
                              sourceUrl: articleDetails.data.link?.url ?? null,
                              updatedAt: articleDetails.data.updatedAt,
                              updatedBy: articleDetails.data.updatedBy?.name ?? articleDetails.data.updatedBy?.email,
                              updatedById: articleDetails.data.updatedById
                            }}
                          />
                          {articleDetails.data.summary && (
                            <MetadataFields
                              title="Summary"
                              values={{
                                generatedAt: articleDetails.data.summary.generatedAt,
                                language: articleDetails.data.summary.language,
                                model: articleDetails.data.summary.modelName,
                                tokens: articleDetails.data.summary.tokenCount,
                                version: articleDetails.data.summary.version
                              }}
                            />
                          )}
                        </>
                      ))}
                  </div>
                ),
                icon: Info,
                label: 'Information',
                value: 'information'
              }
            ]}
            label="Injests details"
            onValueChange={setDrawerTab}
            value={drawerTab}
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
      <div className="mb-4 grid grid-cols-1 items-end gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-[auto_minmax(180px,1fr)_180px_auto]">
        <Button
          disabled={busy || editor !== null}
          icon={Plus}
          onClick={() => {
            setDeleting(null)
            setSelectedArticleId(null)
            setDrawerTab('edit-link')
            setEditor(emptyLink)
          }}
        >
          New link
        </Button>
        <TextField
          label="Search injests"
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
        <IconButton
          className="size-13 min-h-13"
          disabled={!search && feedFilter === 'all'}
          icon={RotateCw}
          label="Reset injest filters"
          onClick={() => {
            setSearch('')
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
          rows={links.data.filter((link) => {
            const matchesFeed =
              feedFilter === 'all' || (feedFilter === 'none' ? link.feedId === null : link.feedId === feedFilter)
            const searchText = search.trim().toLocaleLowerCase()
            const matchesSearch =
              !searchText ||
              [link.url, link.article?.title, link.feed?.name].some((value) =>
                value?.toLocaleLowerCase().includes(searchText)
              )
            return matchesFeed && matchesSearch
          })}
        />
      )}
    </>
  )
}
