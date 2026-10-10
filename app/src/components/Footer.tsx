export function Footer() {
  return (
    <footer className="flex flex-col gap-4 px-6 py-6 text-caption text-text-secondary sm:flex-row sm:items-center sm:justify-between sm:px-10">
      <p>Copyright &copy; {new Date().getFullYear()} ThinqBridge. All rights reserved.</p>
      <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-6 gap-y-2">
        <a className="transition-colors hover:text-text-primary" href="/privacy">
          Privacy
        </a>
        <a className="transition-colors hover:text-text-primary" href="/terms">
          Terms
        </a>
        <a className="transition-colors hover:text-text-primary" href="mailto:feedback@thinqbridge.com">
          Send feedback
        </a>
      </nav>
    </footer>
  )
}
