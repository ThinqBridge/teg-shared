export function FieldHelp({ description, error, id }: { description?: string; error?: string; id: string }) {
  if (!error && !description) return null

  return (
    <p className={error ? 'text-small text-danger' : 'text-small text-text-secondary'} id={id}>
      {error || description}
    </p>
  )
}
