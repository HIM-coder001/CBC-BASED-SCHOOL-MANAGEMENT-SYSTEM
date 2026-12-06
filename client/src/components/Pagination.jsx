import { Button } from './ui'
import { ChevronLeft, ChevronRight } from 'lucide-react'

export default function Pagination({ totalItems, currentPage, pageSize, onPageChange, summary }) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const firstItem = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1
  const lastItem = Math.min(currentPage * pageSize, totalItems)

  return (
    <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-slate-500" aria-live="polite">
        Showing {firstItem}–{lastItem} of {totalItems}
        {summary ? ` · ${summary}` : ''}
      </p>
      <nav className="flex items-center gap-2" aria-label="Pagination">
        <Button
          variant="secondary"
          size="sm"
          className="pagination-previous"
          disabled={currentPage <= 1}
          aria-label="Go to previous page"
          onClick={() => onPageChange(currentPage - 1)}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          <span>Previous</span>
        </Button>
        <span className="min-w-[6.5rem] rounded-lg bg-slate-100 px-3 py-2 text-center text-sm font-medium text-slate-700" aria-current="page">
          Page {currentPage} of {totalPages}
        </span>
        <Button
          variant="primary"
          size="sm"
          disabled={currentPage >= totalPages}
          aria-label="Go to next page"
          onClick={() => onPageChange(currentPage + 1)}
        >
          <span>Next</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </nav>
    </div>
  )
}
