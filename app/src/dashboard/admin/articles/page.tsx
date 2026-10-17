import type { ColDef, ICellRendererParams } from 'ag-grid-community'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, Eye, Plus, RotateCw, Save, X } from 'lucide-react'
import { useId, useState } from 'react'
import { useForm } from 'react-hook-form'

import { Button, Feedback, FieldHelp, FormLabel, IconButton, Select, TextField } from '../../../components/ui'
import { DataGrid } from '../../../components/ui/DataGrid'
import { Drawer } from '../../../components/ui/Drawer'
import { MetadataFields } from '../../../components/ui/MetadataFields'
import { useTRPC } from '../../../trpc'
import { runAsyncAction } from '../../../utils/async'
import { notificationFeedback } from '../../../utils/notifications'

type IdeaForm = { ideaText: string; title: string }

export default function AdministratorArticlesPage() {
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const formId = useId()
  const articles = useQuery(trpc.articles.list.queryOptions(undefined, { retry: false }))
  const createArticle = useMutation(trpc.articles.create.mutationOptions())
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const { setError, setNotice } = notificationFeedback
  const {
    formState: { errors },
    handleSubmit,
    register,
    reset
  } = useForm<IdeaForm>({ defaultValues: { ideaText: '', title: '' } })
  const [articleId, setArticleId] = useState<null | string>(null)
  const [search, setSearch] = useState('')
  const [kind, setKind] = useState('all')
  const details = useQuery(
    trpc.articles.details.queryOptions({ id: articleId ?? '' }, { enabled: Boolean(articleId), retry: false })
  )
  type ArticleRow = NonNullable<typeof articles.data>[number]

  async function saveIdea(values: IdeaForm) {
    await runAsyncAction(
      async () => {
        await createArticle.mutateAsync(values)
        setCreating(false)
        setKind('all')
        setSearch('')
        await queryClient.invalidateQueries({ queryKey: trpc.articles.list.queryKey() })
        setNotice('Idea created.', values.title.trim())
      },
      { setBusy, setError, setNotice }
    )
  }

  const columns: ColDef<ArticleRow>[] = [
    { field: 'title', minWidth: 240 },
    { field: 'kind', headerName: 'Type', minWidth: 110 },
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
          <IconButton
            disabled={articleId !== null || creating}
            icon={Eye}
            label={`View ${data.title}`}
            onClick={() => setArticleId(data.id)}
          />
        ) : null,
      colId: 'actions',
      filter: false,
      flex: 0,
      headerName: 'Actions',
      minWidth: 72,
      pinned: 'right',
      sortable: false
    }
  ]

  return (
    <>
      <h1 className="mb-4 text-lead font-semibold">Articles</h1>
      {creating && (
        <Drawer
          disabled={busy}
          footer={
            <>
              <Button disabled={busy} icon={X} onClick={() => setCreating(false)} variant="secondary">
                Cancel
              </Button>
              <Button form={formId} icon={Save} loading={busy} type="submit">
                Create idea
              </Button>
            </>
          }
          onClose={() => setCreating(false)}
          returnFocusLabel="New idea"
          title="New idea"
        >
          <form className="grid gap-7" id={formId} onSubmit={handleSubmit(saveIdea)}>
            <div className="border-b border-border-subtle pb-5">
              <h2 className="text-lead font-semibold">New idea</h2>
              <p className="mt-1 text-small text-text-secondary">
                Save your own idea as an article without a source link.
              </p>
            </div>
            <TextField
              autoFocus
              disabled={busy}
              error={errors.title?.message}
              label="Title"
              maxLength={300}
              {...register('title', {
                maxLength: { message: 'Title must be 300 characters or fewer.', value: 300 },
                validate: (value) => value.trim().length > 0 || 'Enter a title.'
              })}
            />
            <div className="grid gap-2">
              <FormLabel htmlFor={`${formId}-idea`} required>
                Idea
              </FormLabel>
              <FieldHelp error={errors.ideaText?.message} id={`${formId}-idea-message`} />
              <textarea
                aria-describedby={errors.ideaText ? `${formId}-idea-message` : undefined}
                aria-invalid={Boolean(errors.ideaText)}
                className="min-h-48 w-full rounded-control border border-border bg-background-elevated px-4 py-3 text-body text-text-primary outline-none focus:border-link focus:ring-3 focus:ring-link/15 disabled:opacity-50 aria-invalid:border-danger"
                disabled={busy}
                id={`${formId}-idea`}
                maxLength={50000}
                rows={10}
                {...register('ideaText', {
                  maxLength: { message: 'Idea must be 50,000 characters or fewer.', value: 50000 },
                  validate: (value) => value.trim().length > 0 || 'Enter your idea.'
                })}
              />
            </div>
          </form>
        </Drawer>
      )}
      <div className="mb-4 grid grid-cols-1 items-end gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-[auto_minmax(180px,1fr)_180px]">
        <Button
          disabled={creating || articleId !== null}
          icon={Plus}
          onClick={() => {
            reset()
            setError('')
            setNotice('')
            setCreating(true)
          }}
        >
          New idea
        </Button>
        <TextField
          label="Search articles"
          onChange={(event) => setSearch(event.target.value)}
          type="search"
          value={search}
        />
        <Select
          label="Article type"
          onValueChange={setKind}
          options={[
            { label: '', value: 'all' },
            { label: 'Link', value: 'LINK' },
            { label: 'Idea', value: 'IDEA' }
          ]}
          value={kind}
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
        <DataGrid
          columns={columns}
          rows={articles.data.filter((article) => kind === 'all' || article.kind === kind)}
          search={search}
        />
      )}
      {articleId && (
        <Drawer
          onClose={() => setArticleId(null)}
          returnFocusLabel={`View ${articles.data?.find((article) => article.id === articleId)?.title ?? 'article'}`}
          title="Article and summary"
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
            <div className="grid gap-8">
              <section className="grid gap-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-caption font-semibold uppercase tracking-[0.08em] text-link">
                      {details.data.kind === 'IDEA' ? 'Idea' : 'Article'}
                    </p>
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
                {details.data.ideaText && (
                  <p className="whitespace-pre-wrap rounded-xl bg-background-elevated p-4 text-small">
                    {details.data.ideaText}
                  </p>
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
              <section className="grid gap-3 border-t border-border-subtle pt-6">
                <h3 className="text-lead font-semibold">Summary</h3>
                {details.data.summary ? (
                  <>
                    <p className="whitespace-pre-wrap text-body leading-relaxed">{details.data.summary.summary}</p>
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
              <section className="border-t border-border-subtle pt-6">
                <MetadataFields
                  title="Article details"
                  values={{
                    author: details.data.author,
                    contentHash: details.data.contentHash,
                    createdAt: details.data.createdAt,
                    createdBy: details.data.createdBy?.name ?? details.data.createdBy?.email,
                    extractedAt: details.data.extractedAt,
                    language: details.data.language,
                    publishedAt: details.data.publishedAt,
                    siteName: details.data.siteName,
                    updatedAt: details.data.updatedAt,
                    updatedBy: details.data.updatedBy?.name ?? details.data.updatedBy?.email
                  }}
                />
              </section>
            </div>
          )}
        </Drawer>
      )}
    </>
  )
}
