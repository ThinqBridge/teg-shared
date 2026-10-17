import type { ColDef, ICellRendererParams } from 'ag-grid-community'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, Eye, FileText, Info, Pencil, RotateCw, Save, Trash2, X } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useForm } from 'react-hook-form'

import { Button, Feedback, FieldHelp, FormLabel, IconButton, TextField } from '../../../components/ui'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog'
import { DataGrid } from '../../../components/ui/DataGrid'
import { Drawer } from '../../../components/ui/Drawer'
import { MetadataFields } from '../../../components/ui/MetadataFields'
import { Tabs } from '../../../components/ui/Tabs'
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

export default function AdministratorArticlesPage() {
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const formId = useId()
  const articles = useQuery(trpc.articles.list.queryOptions(undefined, { refetchInterval: 5000, retry: false }))
  const updateArticle = useMutation(trpc.articles.update.mutationOptions())
  const deleteArticle = useMutation(trpc.articles.delete.mutationOptions())
  const [articleId, setArticleId] = useState<null | string>(null)
  const [articleTab, setArticleTab] = useState('form')
  const [busy, setBusy] = useState(false)
  const { setError, setNotice } = notificationFeedback
  const {
    formState: { errors },
    handleSubmit,
    register,
    reset
  } = useForm<ArticleForm>()
  const [search, setSearch] = useState('')
  const details = useQuery(
    trpc.articles.details.queryOptions({ id: articleId ?? '' }, { enabled: Boolean(articleId), retry: false })
  )
  type ArticleRow = NonNullable<typeof articles.data>[number]
  const [deleting, setDeleting] = useState<ArticleRow | null>(null)

  useEffect(() => {
    if (details.data) {
      reset({
        author: details.data.author ?? '',
        contentText: details.data.contentText ?? '',
        description: details.data.description ?? '',
        imageUrl: details.data.imageUrl ?? '',
        language: details.data.language ?? '',
        siteName: details.data.siteName ?? '',
        title: details.data.title
      })
    }
  }, [details.data, reset])

  async function saveArticle(values: ArticleForm) {
    if (!articleId) return
    const id = articleId
    await runAsyncAction(
      async () => {
        await updateArticle.mutateAsync({ ...values, id })
        setArticleId(null)
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: trpc.articles.list.queryKey() }),
          queryClient.invalidateQueries({ queryKey: trpc.articles.details.queryKey({ id }) })
        ])
        setNotice('Article updated.', values.title.trim())
      },
      { setBusy, setError, setNotice }
    )
  }

  async function removeArticle() {
    if (!deleting) return
    const current = deleting
    await runAsyncAction(
      async () => {
        await deleteArticle.mutateAsync({ id: current.id })
        setDeleting(null)
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: trpc.articles.list.queryKey() }),
          queryClient.invalidateQueries({ queryKey: trpc.articles.details.queryKey({ id: current.id }) })
        ])
        setNotice('Article deleted.', `${current.title} was removed from the article list.`)
      },
      { setBusy, setError, setNotice }
    )
  }

  const columns: ColDef<ArticleRow>[] = [
    { field: 'title', minWidth: 240 },
    { field: 'siteName', headerName: 'Publication', minWidth: 160, valueFormatter: ({ value }) => value ?? '—' },
    {
      field: 'summary',
      headerName: 'Summary',
      minWidth: 140,
      valueGetter: ({ data }) => (data?.summary ? 'Available' : 'Not generated')
    },
    {
      field: 'publishedAt',
      headerName: 'Published',
      valueFormatter: ({ value }) => (value ? new Date(value).toLocaleDateString() : '—')
    },
    {
      cellRenderer: ({ data }: ICellRendererParams<ArticleRow>) =>
        data ? (
          <div className="flex h-full items-center gap-1">
            <IconButton
              disabled={busy || articleId !== null || deleting !== null}
              icon={Pencil}
              label={`Edit ${data.title}`}
              onClick={() => {
                setError('')
                setNotice('')
                setArticleTab('form')
                setArticleId(data.id)
              }}
            />
            <IconButton
              className="text-danger"
              disabled={busy || articleId !== null || deleting !== null}
              icon={Trash2}
              label={`Delete ${data.title}`}
              onClick={() => {
                setError('')
                setNotice('')
                setDeleting(data)
              }}
            />
          </div>
        ) : null,
      colId: 'actions',
      filter: false,
      flex: 0,
      headerName: 'Actions',
      minWidth: 104,
      pinned: 'right',
      sortable: false
    }
  ]

  return (
    <>
      <h1 className="mb-4 text-lead font-semibold">Articles</h1>
      {deleting && (
        <ConfirmDialog
          busy={busy}
          message={`Delete ${deleting.title}? It will be removed from the article list.`}
          onCancel={() => setDeleting(null)}
          onConfirm={() => void removeArticle()}
          returnFocusLabel={`Delete ${deleting.title}`}
          title="Delete article"
        />
      )}
      <div className="mb-4">
        <TextField
          label="Search articles"
          onChange={(event) => setSearch(event.target.value)}
          type="search"
          value={search}
        />
      </div>
      {articles.isPending ? (
        <Feedback variant="info">Loading articles...</Feedback>
      ) : articles.isError ? (
        <>
          <Feedback>{articles.error.message}</Feedback>
          <Button className="mt-3" icon={RotateCw} onClick={() => void articles.refetch()} variant="secondary">
            Try again
          </Button>
        </>
      ) : (
        <DataGrid columns={columns} rows={articles.data} search={search} />
      )}
      {articleId && (
        <Drawer
          disabled={busy}
          footer={
            <>
              <Button disabled={busy} icon={X} onClick={() => setArticleId(null)} variant="secondary">
                Cancel
              </Button>
              {articleTab === 'form' && (
                <Button
                  disabled={!details.data || details.isError}
                  form={formId}
                  icon={Save}
                  loading={busy}
                  type="submit"
                >
                  Save article
                </Button>
              )}
            </>
          }
          onClose={() => {
            setArticleId(null)
            setError('')
          }}
          returnFocusLabel={`Edit ${articles.data?.find((article) => article.id === articleId)?.title ?? 'article'}`}
          title="Edit article"
        >
          {details.isPending ? (
            <Feedback variant="info">Loading article information...</Feedback>
          ) : details.isError ? (
            <>
              <Feedback>{details.error.message}</Feedback>
              <Button className="mt-3" icon={RotateCw} onClick={() => void details.refetch()} variant="secondary">
                Try again
              </Button>
            </>
          ) : (
            <Tabs
              disabled={busy}
              items={[
                {
                  content: (
                    <form className="grid gap-7" id={formId} onSubmit={handleSubmit(saveArticle)}>
                      <div className="border-b border-border-subtle pb-5">
                        <h3 className="text-lead font-semibold">Article details</h3>
                        <p className="mt-1 text-small text-text-secondary">
                          Edit the article text and metadata. Saving does not regenerate its summary.
                        </p>
                      </div>
                      <TextField
                        autoFocus
                        disabled={busy}
                        error={errors.title?.message}
                        label="Title"
                        maxLength={1000}
                        {...register('title', {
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
                          error={errors[field]?.message}
                          key={field}
                          label={label}
                          maxLength={maxLength}
                          {...register(field, {
                            maxLength: {
                              message: `${label} must be ${maxLength} characters or fewer.`,
                              value: maxLength
                            }
                          })}
                        />
                      ))}
                      <TextField
                        disabled={busy}
                        error={errors.imageUrl?.message}
                        label="Image URL"
                        maxLength={2048}
                        type="url"
                        {...register('imageUrl', {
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
                          <FormLabel htmlFor={`${formId}-${field}`}>{label}</FormLabel>
                          <FieldHelp error={errors[field]?.message} id={`${formId}-${field}-message`} />
                          <textarea
                            aria-describedby={errors[field] ? `${formId}-${field}-message` : undefined}
                            aria-invalid={Boolean(errors[field])}
                            className="w-full rounded-control border border-border bg-background-elevated px-4 py-3 text-body text-text-primary outline-none focus:border-link focus:ring-3 focus:ring-link/15 disabled:opacity-50 aria-invalid:border-danger"
                            disabled={busy}
                            id={`${formId}-${field}`}
                            maxLength={maxLength}
                            rows={rows}
                            {...register(field, {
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
                  label: 'Form',
                  value: 'form'
                },
                {
                  content: (
                    <div className="grid gap-8">
                      <section className="grid gap-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="text-caption font-semibold uppercase tracking-[0.08em] text-link">Article</p>
                            <h2 className="mt-2 text-heading-sm font-semibold">{details.data.title}</h2>
                          </div>
                          {details.data.link && (
                            <a
                              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border-subtle px-3 text-small font-medium text-link no-underline hover:bg-background-elevated"
                              href={details.data.link.url}
                              rel="noreferrer"
                              target="_blank"
                            >
                              Open source <ExternalLink aria-hidden size={16} />
                            </a>
                          )}
                        </div>
                        {details.data.description && (
                          <p className="text-small text-text-secondary">{details.data.description}</p>
                        )}
                        {details.data.imageUrl && (
                          <img
                            alt=""
                            className="max-h-64 w-full rounded-xl object-cover"
                            loading="lazy"
                            src={details.data.imageUrl}
                          />
                        )}
                      </section>
                      {details.data.contentText && (
                        <section className="grid gap-3 border-t border-border-subtle pt-6">
                          <h3 className="text-lead font-semibold">Article text</h3>
                          <p className="whitespace-pre-wrap text-body leading-relaxed">{details.data.contentText}</p>
                        </section>
                      )}
                      {!details.data.contentText && <Feedback variant="info">No article text is available.</Feedback>}
                    </div>
                  ),
                  icon: Eye,
                  label: 'Preview',
                  value: 'preview'
                },
                {
                  content: (
                    <section className="grid gap-3">
                      <h3 className="text-lead font-semibold">Summary</h3>
                      {details.data.summary ? (
                        <>
                          <p className="whitespace-pre-wrap text-body leading-relaxed">
                            {details.data.summary.summary}
                          </p>
                          <MetadataFields
                            values={{
                              generatedAt: details.data.summary.generatedAt,
                              language: details.data.summary.language,
                              model: details.data.summary.modelName,
                              tokens: details.data.summary.tokenCount,
                              version: details.data.summary.version
                            }}
                          />
                        </>
                      ) : (
                        <Feedback variant="info">No summary has been generated for this article yet.</Feedback>
                      )}
                    </section>
                  ),
                  icon: FileText,
                  label: 'Summary',
                  value: 'summary'
                },
                {
                  content: (
                    <MetadataFields
                      title="Article details"
                      values={{
                        author: details.data.author,
                        contentHash: details.data.contentHash,
                        createdAt: details.data.createdAt,
                        createdBy: details.data.createdBy?.name ?? details.data.createdBy?.email,
                        createdById: details.data.createdById,
                        extractedAt: details.data.extractedAt,
                        id: details.data.id,
                        language: details.data.language,
                        publishedAt: details.data.publishedAt,
                        siteName: details.data.siteName,
                        sourceUrl: details.data.link?.url ?? null,
                        updatedAt: details.data.updatedAt,
                        updatedBy: details.data.updatedBy?.name ?? details.data.updatedBy?.email,
                        updatedById: details.data.updatedById
                      }}
                    />
                  ),
                  icon: Info,
                  label: 'Information',
                  value: 'information'
                }
              ]}
              label="Article details"
              onValueChange={setArticleTab}
              value={articleTab}
            />
          )}
        </Drawer>
      )}
    </>
  )
}
