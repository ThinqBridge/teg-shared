import type { ColDef, GridApi } from 'ag-grid-community'

import { AllCommunityModule, ModuleRegistry, themeQuartz } from 'ag-grid-community'
import { AgGridReact } from 'ag-grid-react'
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'

import { IconButton } from './IconButton'

ModuleRegistry.registerModules([AllCommunityModule])

const theme = themeQuartz.withParams({
  accentColor: 'var(--link)',
  backgroundColor: 'var(--background)',
  borderColor: 'var(--border-subtle)',
  fontFamily: 'inherit',
  fontSize: 14,
  foregroundColor: 'var(--text-primary)',
  headerBackgroundColor: 'var(--background-subtle)',
  wrapperBorderRadius: 8
})

export function DataGrid<Row extends { id: string }>({
  columns,
  rows,
  search = ''
}: {
  columns: ColDef<Row>[]
  rows: Row[]
  search?: string
}) {
  const container = useRef<HTMLDivElement>(null)
  const api = useRef<GridApi<Row> | null>(null)
  const [height, setHeight] = useState(520)
  const [pagination, setPagination] = useState({ page: 0, pages: 0, size: 0, total: 0 })

  function updatePagination({ api: grid }: { api: GridApi<Row> }) {
    api.current = grid
    setPagination({
      page: grid.paginationGetCurrentPage(),
      pages: grid.paginationGetTotalPages(),
      size: grid.paginationGetPageSize(),
      total: grid.paginationGetRowCount()
    })
  }

  useLayoutEffect(() => {
    const element = container.current
    if (!element) return
    const resize = () => {
      const top = element.getBoundingClientRect().top + window.scrollY
      setHeight(Math.max(280, window.innerHeight - top - 24))
    }
    const observer = new ResizeObserver(resize)
    if (element.parentElement) observer.observe(element.parentElement)
    window.addEventListener('resize', resize)
    resize()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', resize)
    }
  }, [])

  return (
    <div className="thinqBridge-grid flex w-full min-w-0 flex-col" ref={container} style={{ height }}>
      <div className="min-h-0 flex-1">
        <AgGridReact<Row>
          columnDefs={columns}
          defaultColDef={{ filter: true, flex: 1, minWidth: 140, resizable: true, sortable: true }}
          getRowId={({ data }) => data.id}
          onFirstDataRendered={({ api: grid }) => {
            requestAnimationFrame(() => grid.autoSizeColumns(['actions']))
          }}
          onGridReady={updatePagination}
          onPaginationChanged={updatePagination}
          pagination
          paginationAutoPageSize
          paginationPageSizeSelector={false}
          quickFilterText={search}
          rowData={rows}
          rowHeight={64}
          suppressPaginationPanel
          theme={theme}
        />
      </div>
      <footer
        aria-label="Grid pagination"
        className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-3 px-2 py-2 text-small text-text-secondary"
      >
        <span aria-live="polite">
          {pagination.pages <= 1
            ? `${pagination.total} ${pagination.total === 1 ? 'row' : 'rows'}`
            : `${pagination.page * pagination.size + 1}-${Math.min((pagination.page + 1) * pagination.size, pagination.total)} of ${pagination.total}`}
        </span>
        {pagination.pages > 1 && (
          <nav aria-label="Grid pages" className="flex items-center gap-1">
            <IconButton
              className="size-9 min-h-9 rounded-full bg-background-subtle"
              disabled={pagination.page === 0}
              icon={ChevronsLeft}
              label="First page"
              onClick={() => api.current?.paginationGoToFirstPage()}
            />
            <IconButton
              className="size-9 min-h-9 rounded-full bg-background-subtle"
              disabled={pagination.page === 0}
              icon={ChevronLeft}
              label="Previous page"
              onClick={() => api.current?.paginationGoToPreviousPage()}
            />
            <span className="px-2 tabular-nums">
              {pagination.page + 1} of {pagination.pages}
            </span>
            <IconButton
              className="size-9 min-h-9 rounded-full bg-background-subtle"
              disabled={pagination.page >= pagination.pages - 1}
              icon={ChevronRight}
              label="Next page"
              onClick={() => api.current?.paginationGoToNextPage()}
            />
            <IconButton
              className="size-9 min-h-9 rounded-full bg-background-subtle"
              disabled={pagination.page >= pagination.pages - 1}
              icon={ChevronsRight}
              label="Last page"
              onClick={() => api.current?.paginationGoToLastPage()}
            />
          </nav>
        )}
      </footer>
    </div>
  )
}
