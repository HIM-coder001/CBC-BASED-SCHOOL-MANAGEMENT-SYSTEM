import { useCallback, useEffect, useMemo, useState } from 'react'
import Layout from '../components/Layout'
import {
  BookOpen, Plus, Eye, CheckCircle2, Clock, AlertTriangle, TrendingUp,
} from 'lucide-react'
import {
  Card, Button, Input, Modal, EmptyState, SkeletonTable, Skeleton, PageHeader, Badge, StatCard,
} from '../components/ui'
import Pagination from '../components/Pagination'
import {
  ActiveFilters, DetailDrawer, DirectorySearch, ErrorBanner, InfoField, PersonAvatar,
  SearchSelect, StudentPicker,
} from '../components/directory'
import { libraryAPI, apiErrorMessage } from '../api'
import { formatDateOnly, isDateBeforeToday, todayLocalISO, tomorrowLocalISO } from '../utils/dateOnly'
import { notifySuccess } from '../utils/toast'
import { useAuthStore } from '../store'

const PAGE_SIZE = 8
const EMPTY_BOOK_FORM = { title: '', author: '', isbn: '', copies: '1' }

const addDaysLocalISO = (days) => {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return todayLocalISO(date)
}

const isOverdue = (loan) => isDateBeforeToday(loan?.dueDate)
const isDueToday = (loan) =>
  Boolean(loan?.dueDate) && String(loan.dueDate).slice(0, 10) === todayLocalISO()

const loanStatus = (loan) => {
  if (isOverdue(loan)) return { label: 'Overdue', variant: 'danger' }
  if (isDueToday(loan)) return { label: 'Due today', variant: 'warning' }
  return { label: 'On time', variant: 'success' }
}

export default function Library() {
  const { user } = useAuthStore()
  const isAdmin = user?.role === 'ADMIN'

  const [books, setBooks] = useState([])
  const [loans, setLoans] = useState([])
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')

  const [tab, setTab] = useState('books')
  const [search, setSearch] = useState('')
  const [bookFilter, setBookFilter] = useState('all')
  const [loanFilter, setLoanFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [selectedBookId, setSelectedBookId] = useState(null)

  const [bookModal, setBookModal] = useState(false)
  const [bookForm, setBookForm] = useState(EMPTY_BOOK_FORM)
  const [bookError, setBookError] = useState('')
  const [savingBook, setSavingBook] = useState(false)

  const [loanModal, setLoanModal] = useState(false)
  const [loanForm, setLoanForm] = useState({ bookId: '', studentId: '', dueDate: '' })
  const [loanError, setLoanError] = useState('')
  const [savingLoan, setSavingLoan] = useState(false)

  const [returnTarget, setReturnTarget] = useState(null)
  const [returning, setReturning] = useState(false)
  const [returnError, setReturnError] = useState('')

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true)
    setPageError('')
    const results = await Promise.allSettled([
      libraryAPI.getBooks(),
      libraryAPI.getLoans(),
    ])
    if (results[0].status === 'fulfilled') {
      setBooks(results[0].value.data?.data ?? [])
    }
    if (results[1].status === 'fulfilled') {
      setLoans(results[1].value.data?.data ?? [])
    }
    const failed = results.find(result => result.status === 'rejected')
    if (failed) setPageError(apiErrorMessage(failed.reason, 'Failed to load library data.'))
    if (!silent) setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])
  useEffect(() => { setPage(1) }, [tab, search, bookFilter, loanFilter])

  const selectedBook = useMemo(
    () => books.find(book => book.id === selectedBookId) ?? null,
    [books, selectedBookId],
  )

  const stats = useMemo(() => {
    const totalCopies = books.reduce((sum, book) => sum + Number(book.copies || 0), 0)
    const availableCopies = books.reduce((sum, book) => sum + Number(book.available || 0), 0)
    const overdueCount = loans.filter(isOverdue).length
    return {
      totalCopies,
      availableCopies,
      onLoan: Math.max(0, totalCopies - availableCopies),
      overdueCount,
    }
  }, [books, loans])

  const bookCounts = useMemo(() => {
    const available = books.filter(book => Number(book.available || 0) > 0).length
    return { all: books.length, available, out: books.length - available }
  }, [books])

  const loanCounts = useMemo(() => ({
    all: loans.length,
    overdue: loans.filter(isOverdue).length,
    dueToday: loans.filter(isDueToday).length,
  }), [loans])

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase()
    return books.filter(book => {
      if (bookFilter === 'available' && Number(book.available || 0) <= 0) return false
      if (bookFilter === 'out' && Number(book.available || 0) > 0) return false
      if (!q) return true
      return [book.title, book.author, book.isbn]
        .filter(Boolean).join(' ').toLowerCase().includes(q)
    })
  }, [books, search, bookFilter])

  const filteredLoans = useMemo(() => {
    const q = search.trim().toLowerCase()
    return loans.filter(loan => {
      if (loanFilter === 'overdue' && !isOverdue(loan)) return false
      if (loanFilter === 'dueToday' && !isDueToday(loan)) return false
      if (!q) return true
      return [
        loan.book?.title,
        loan.book?.isbn,
        loan.student?.fullName,
        loan.student?.admissionNo,
      ].filter(Boolean).join(' ').toLowerCase().includes(q)
    })
  }, [loans, search, loanFilter])

  const pageTotal = tab === 'books' ? filteredBooks.length : filteredLoans.length
  const pageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return tab === 'books'
      ? filteredBooks.slice(start, start + PAGE_SIZE)
      : filteredLoans.slice(start, start + PAGE_SIZE)
  }, [tab, page, filteredBooks, filteredLoans])

  const availableBookOptions = useMemo(
    () => books
      .filter(book => Number(book.available || 0) > 0)
      .map(book => ({
        value: String(book.id),
        label: book.title,
        sublabel: [book.author || 'Unknown author', `${book.available} available`].join(' · '),
      })),
    [books],
  )

  const bookLoans = useMemo(
    () => selectedBook ? loans.filter(loan => loan.bookId === selectedBook.id) : [],
    [loans, selectedBook],
  )

  const openBookModal = () => {
    setBookForm(EMPTY_BOOK_FORM)
    setBookError('')
    setBookModal(true)
  }

  const openLoanModal = (bookId = '') => {
    setLoanForm({
      bookId: bookId ? String(bookId) : '',
      studentId: '',
      dueDate: addDaysLocalISO(7),
    })
    setLoanError('')
    setLoanModal(true)
  }

  const handleCreateBook = async (event) => {
    event.preventDefault()
    const title = bookForm.title.trim()
    if (!title) {
      setBookError('Book title is required.')
      return
    }
    const copies = Number(bookForm.copies)
    if (!Number.isInteger(copies) || copies < 1) {
      setBookError('Copies must be a whole number of at least 1.')
      return
    }
    setSavingBook(true)
    setBookError('')
    try {
      await libraryAPI.createBook({
        title,
        author: bookForm.author.trim() || undefined,
        isbn: bookForm.isbn.trim() || undefined,
        copies,
      })
      notifySuccess('Book added to the library.')
      setBookModal(false)
      await load({ silent: true })
    } catch (err) {
      setBookError(apiErrorMessage(err, 'Could not add the book.'))
    } finally {
      setSavingBook(false)
    }
  }

  const handleLoanBook = async (event) => {
    event.preventDefault()
    if (!loanForm.bookId) {
      setLoanError('Select a book to loan.')
      return
    }
    const book = books.find(item => String(item.id) === String(loanForm.bookId))
    if (!book || Number(book.available || 0) < 1) {
      setLoanError('That book is no longer available for loan.')
      return
    }
    if (!loanForm.studentId) {
      setLoanError('Select the learner borrowing the book.')
      return
    }
    if (!loanForm.dueDate) {
      setLoanError('Set a due date.')
      return
    }
    if (loanForm.dueDate < tomorrowLocalISO()) {
      setLoanError('Due date must be after today.')
      return
    }
    setSavingLoan(true)
    setLoanError('')
    try {
      await libraryAPI.loan({
        bookId: Number(loanForm.bookId),
        studentId: Number(loanForm.studentId),
        dueDate: loanForm.dueDate,
      })
      notifySuccess('Book loaned successfully.')
      setLoanModal(false)
      await load({ silent: true })
    } catch (err) {
      setLoanError(apiErrorMessage(err, 'Could not loan the book.'))
    } finally {
      setSavingLoan(false)
    }
  }

  const openReturnModal = (loan) => {
    setReturnTarget(loan)
    setReturnError('')
  }

  const handleReturnBook = async () => {
    if (!returnTarget) return
    setReturning(true)
    setReturnError('')
    try {
      await libraryAPI.returnBook(returnTarget.id)
      notifySuccess('Book marked as returned.')
      setReturnTarget(null)
      await load({ silent: true })
    } catch (err) {
      setReturnError(apiErrorMessage(err, 'Could not mark the book as returned.'))
    } finally {
      setReturning(false)
    }
  }

  const bookFilterChips = []
  if (bookFilter !== 'all') {
    bookFilterChips.push({
      key: 'availability',
      label: bookFilter === 'available' ? 'Available only' : 'Out of stock',
      onRemove: () => setBookFilter('all'),
    })
  }
  if (search.trim()) {
    const value = search.trim()
    bookFilterChips.push({
      key: 'search',
      label: `Search: “${value.length > 22 ? `${value.slice(0, 22)}…` : value}”`,
      onRemove: () => setSearch(''),
    })
  }

  const loanFilterChips = []
  if (loanFilter !== 'all') {
    loanFilterChips.push({
      key: 'loanStatus',
      label: loanFilter === 'overdue' ? 'Overdue only' : 'Due today',
      onRemove: () => setLoanFilter('all'),
    })
  }
  if (search.trim()) {
    const value = search.trim()
    loanFilterChips.push({
      key: 'search',
      label: `Search: “${value.length > 22 ? `${value.slice(0, 22)}…` : value}”`,
      onRemove: () => setSearch(''),
    })
  }

  const clearFilters = () => {
    setSearch('')
    if (tab === 'books') setBookFilter('all')
    else setLoanFilter('all')
  }

  return (
    <Layout>
    <div className="space-y-6">
      <PageHeader
        title="Library"
        subtitle="Book inventory, active loans, and overdue tracking"
        actions={(
          <>
            {isAdmin && (
              <Button variant="secondary" className="inline-flex items-center gap-2" onClick={openBookModal}>
                <BookOpen className="h-4 w-4" />
                Add Book
              </Button>
            )}
            <Button className="inline-flex items-center gap-2" onClick={() => openLoanModal()}>
              <Plus className="h-4 w-4" />
              Loan Book
            </Button>
          </>
        )}
      />

      <ErrorBanner onClose={() => setPageError('')}>{pageError}</ErrorBanner>

      {loading ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-[76px]" />
            ))}
          </div>
          <Card>
            <SkeletonTable rows={5} cols={4} />
          </Card>
        </>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Total Copies"
              value={stats.totalCopies}
              icon={BookOpen}
              color="brand"
              trend={`${books.length} title${books.length === 1 ? '' : 's'} in catalogue`}
            />
            <StatCard
              title="Available Now"
              value={stats.availableCopies}
              icon={CheckCircle2}
              color="emerald"
              trend="Copies ready to borrow"
            />
            <StatCard
              title="On Loan"
              value={stats.onLoan}
              icon={TrendingUp}
              color="violet"
              trend={`${loans.length} active loan${loans.length === 1 ? '' : 's'}`}
            />
            <StatCard
              title="Overdue"
              value={stats.overdueCount}
              icon={AlertTriangle}
              color="rose"
              trend={stats.overdueCount ? 'Follow up with borrowers' : 'No overdue books'}
            />
          </div>

          <Card>
            <div className="flex flex-col gap-4 border-b border-surface-200 pb-4">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTab('books')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                    tab === 'books'
                      ? 'bg-brand-600 text-white shadow-sm'
                      : 'bg-surface-100 text-slate-600 hover:bg-surface-200'
                  }`}
                >
                  Book Inventory
                  <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                    tab === 'books' ? 'bg-white/20 text-white' : 'bg-white text-slate-500'
                  }`}>
                    {books.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('loans')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                    tab === 'loans'
                      ? 'bg-brand-600 text-white shadow-sm'
                      : 'bg-surface-100 text-slate-600 hover:bg-surface-200'
                  }`}
                >
                  Active Loans
                  <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                    tab === 'loans' ? 'bg-white/20 text-white' : 'bg-white text-slate-500'
                  }`}>
                    {loans.length}
                  </span>
                </button>
              </div>

              <DirectorySearch
                value={search}
                onChange={setSearch}
                placeholder={tab === 'books'
                  ? 'Search by title, author or ISBN…'
                  : 'Search by book, learner or admission no…'}
                className="sm:max-w-md"
              />

              {tab === 'books' ? (
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { key: 'all', label: 'All titles', count: bookCounts.all },
                    { key: 'available', label: 'Available', count: bookCounts.available },
                    { key: 'out', label: 'Out of stock', count: bookCounts.out },
                  ].map(item => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setBookFilter(item.key)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                        bookFilter === item.key
                          ? 'border-brand-200 bg-brand-50 text-brand-700'
                          : 'border-surface-200 bg-white text-slate-600 hover:bg-surface-50'
                      }`}
                    >
                      {item.label}
                      <span className="rounded-full bg-white/70 px-1.5 text-[11px] font-semibold text-slate-500">
                        {item.count}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { key: 'all', label: 'All active', count: loanCounts.all },
                    { key: 'overdue', label: 'Overdue', count: loanCounts.overdue },
                    { key: 'dueToday', label: 'Due today', count: loanCounts.dueToday },
                  ].map(item => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setLoanFilter(item.key)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                        loanFilter === item.key
                          ? 'border-brand-200 bg-brand-50 text-brand-700'
                          : 'border-surface-200 bg-white text-slate-600 hover:bg-surface-50'
                      }`}
                    >
                      {item.label}
                      <span className="rounded-full bg-white/70 px-1.5 text-[11px] font-semibold text-slate-500">
                        {item.count}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <ActiveFilters
                filters={tab === 'books' ? bookFilterChips : loanFilterChips}
                onClearAll={clearFilters}
              />
            </div>

            <div className="pt-4">
              {tab === 'books' && (
                pageItems.length === 0 ? (
                  <EmptyState
                    icon={BookOpen}
                    title={search.trim() || bookFilter !== 'all'
                      ? 'No books match your filters'
                      : 'No books in the library yet'}
                    description={search.trim() || bookFilter !== 'all'
                      ? 'Try a different search term or availability filter.'
                      : 'Add books to start tracking inventory and loans.'}
                    action={isAdmin && !search.trim() && bookFilter === 'all' && (
                      <Button className="inline-flex items-center gap-2" onClick={openBookModal}>
                        <BookOpen className="h-4 w-4" />
                        Add Book
                      </Button>
                    )}
                  />
                ) : (
                  <>
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-surface-200 text-xs uppercase tracking-wide text-slate-400">
                            <th className="pb-3 pr-4 font-semibold">Title</th>
                            <th className="pb-3 pr-4 font-semibold">Author</th>
                            <th className="pb-3 pr-4 font-semibold">ISBN</th>
                            <th className="pb-3 pr-4 font-semibold">Copies</th>
                            <th className="pb-3 pr-4 font-semibold">Available</th>
                            <th className="pb-3 text-right font-semibold">View</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-surface-100">
                          {pageItems.map(book => (
                            <tr
                              key={book.id}
                              onClick={() => setSelectedBookId(book.id)}
                              className="cursor-pointer transition-colors hover:bg-surface-50"
                            >
                              <td className="py-3.5 pr-4">
                                <div className="flex items-center gap-3">
                                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                                    <BookOpen className="h-4 w-4" />
                                  </span>
                                  <span className="font-medium text-slate-800">{book.title}</span>
                                </div>
                              </td>
                              <td className="py-3.5 pr-4 text-slate-600">
                                {book.author || <span className="text-slate-300">—</span>}
                              </td>
                              <td className="whitespace-nowrap py-3.5 pr-4 text-slate-500">
                                {book.isbn || <span className="text-slate-300">—</span>}
                              </td>
                              <td className="py-3.5 pr-4 text-slate-600">{book.copies}</td>
                              <td className="py-3.5 pr-4">
                                <Badge variant={Number(book.available || 0) > 0 ? 'success' : 'danger'}>
                                  {Number(book.available || 0) > 0 ? `${book.available} available` : 'Out of stock'}
                                </Badge>
                              </td>
                              <td className="py-3.5 text-right">
                                <button
                                  type="button"
                                  onClick={(event) => { event.stopPropagation(); setSelectedBookId(book.id) }}
                                  aria-label={`View ${book.title}`}
                                  className="inline-flex items-center justify-center rounded-lg p-2 text-slate-400 transition-colors hover:bg-surface-100 hover:text-brand-600"
                                >
                                  <Eye className="h-4 w-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="space-y-3 md:hidden">
                      {pageItems.map(book => (
                        <button
                          key={book.id}
                          type="button"
                          onClick={() => setSelectedBookId(book.id)}
                          className="w-full rounded-xl border border-surface-200 bg-white p-4 text-left transition-colors hover:border-brand-200 hover:bg-surface-50"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex min-w-0 items-center gap-3">
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                                <BookOpen className="h-4 w-4" />
                              </span>
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-800">{book.title}</p>
                                <p className="truncate text-xs text-slate-400">
                                  {book.author || 'Unknown author'}
                                </p>
                              </div>
                            </div>
                            <Badge variant={Number(book.available || 0) > 0 ? 'success' : 'danger'}>
                              {Number(book.available || 0) > 0 ? `${book.available} left` : 'Out'}
                            </Badge>
                          </div>
                          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="rounded-full bg-surface-100 px-2.5 py-1">
                              {book.copies} cop{book.copies === 1 ? 'y' : 'ies'}
                            </span>
                            {book.isbn && (
                              <span className="rounded-full bg-surface-100 px-2.5 py-1">ISBN {book.isbn}</span>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  </>
                )
              )}

              {tab === 'loans' && (
                pageItems.length === 0 ? (
                  <EmptyState
                    icon={Clock}
                    title={search.trim() || loanFilter !== 'all'
                      ? 'No loans match your filters'
                      : 'No active loans'}
                    description={search.trim() || loanFilter !== 'all'
                      ? 'Try a different learner, book, or status filter.'
                      : 'Loaned books will appear here until they are marked as returned.'}
                    action={!search.trim() && loanFilter === 'all' && books.some(book => Number(book.available || 0) > 0) && (
                      <Button className="inline-flex items-center gap-2" onClick={() => openLoanModal()}>
                        <Plus className="h-4 w-4" />
                        Loan Book
                      </Button>
                    )}
                  />
                ) : (
                  <>
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-surface-200 text-xs uppercase tracking-wide text-slate-400">
                            <th className="pb-3 pr-4 font-semibold">Book</th>
                            <th className="pb-3 pr-4 font-semibold">Learner</th>
                            <th className="pb-3 pr-4 font-semibold">Due</th>
                            <th className="pb-3 text-right font-semibold">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-surface-100">
                          {pageItems.map(loan => {
                            const status = loanStatus(loan)
                            return (
                              <tr key={loan.id} className="transition-colors hover:bg-surface-50">
                                <td className="py-3.5 pr-4">
                                  <p className="font-medium text-slate-800">
                                    {loan.book?.title || 'Untitled book'}
                                  </p>
                                  {loan.book?.author && (
                                    <p className="text-xs text-slate-400">{loan.book.author}</p>
                                  )}
                                </td>
                                <td className="py-3.5 pr-4">
                                  <div className="flex items-center gap-3">
                                    <PersonAvatar name={loan.student?.fullName} size="sm" />
                                    <div className="min-w-0">
                                      <p className="truncate font-medium text-slate-700">
                                        {loan.student?.fullName || 'Unknown learner'}
                                      </p>
                                      <p className="truncate text-xs text-slate-400">
                                        {loan.student?.admissionNo || '—'}
                                      </p>
                                    </div>
                                  </div>
                                </td>
                                <td className="whitespace-nowrap py-3.5 pr-4">
                                  <p className="text-slate-600">{formatDateOnly(loan.dueDate)}</p>
                                  <Badge variant={status.variant} className="mt-1">{status.label}</Badge>
                                </td>
                                <td className="py-3.5 text-right">
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => openReturnModal(loan)}
                                  >
                                    Return
                                  </Button>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="space-y-3 md:hidden">
                      {pageItems.map(loan => {
                        const status = loanStatus(loan)
                        return (
                          <div key={loan.id} className="rounded-xl border border-surface-200 p-4">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-800">
                                  {loan.book?.title || 'Untitled book'}
                                </p>
                                <p className="truncate text-xs text-slate-400">
                                  {loan.book?.author || 'Unknown author'}
                                </p>
                              </div>
                              <Badge variant={status.variant}>{status.label}</Badge>
                            </div>
                            <div className="mt-3 flex items-center gap-3">
                              <PersonAvatar name={loan.student?.fullName} size="sm" />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium text-slate-700">
                                  {loan.student?.fullName || 'Unknown learner'}
                                </p>
                                <p className="text-xs text-slate-400">
                                  {loan.student?.admissionNo || '—'} · Due {formatDateOnly(loan.dueDate)}
                                </p>
                              </div>
                              <Button variant="secondary" size="sm" onClick={() => openReturnModal(loan)}>
                                Return
                              </Button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </>
                )
              )}

              {pageTotal > PAGE_SIZE && (
                <Pagination
                  totalItems={pageTotal}
                  currentPage={page}
                  pageSize={PAGE_SIZE}
                  onPageChange={setPage}
                />
              )}
            </div>
          </Card>
        </>
      )}

      <DetailDrawer
        open={Boolean(selectedBook)}
        onClose={() => setSelectedBookId(null)}
        title={selectedBook?.title || 'Book details'}
        subtitle={selectedBook?.author || 'Unknown author'}
        leading={(
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <BookOpen className="h-5 w-5" />
          </span>
        )}
        footer={selectedBook && (
          <>
            <Button variant="secondary" onClick={() => setSelectedBookId(null)}>Close</Button>
            <Button
              className="inline-flex items-center gap-2"
              disabled={Number(selectedBook.available || 0) < 1}
              onClick={() => openLoanModal(selectedBook.id)}
            >
              <Plus className="h-4 w-4" />
              {Number(selectedBook.available || 0) > 0 ? 'Loan Book' : 'Out of Stock'}
            </Button>
          </>
        )}
      >
        {selectedBook && (
          <>
            <div className="grid grid-cols-2 gap-4">
              <InfoField label="ISBN">{selectedBook.isbn || null}</InfoField>
              <InfoField label="Total copies">{selectedBook.copies}</InfoField>
              <InfoField label="Available">
                <Badge variant={Number(selectedBook.available || 0) > 0 ? 'success' : 'danger'}>
                  {selectedBook.available} available
                </Badge>
              </InfoField>
              <InfoField label="On loan">
                {Math.max(0, Number(selectedBook.copies || 0) - Number(selectedBook.available || 0))}
              </InfoField>
            </div>

            <div>
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-800">Active loans for this title</h3>
                <Badge variant={bookLoans.length ? 'brand' : 'gray'}>{bookLoans.length}</Badge>
              </div>
              {bookLoans.length === 0 ? (
                <div className="rounded-xl border border-dashed border-surface-300 px-4 py-8 text-center">
                  <BookOpen className="mx-auto mb-2 h-6 w-6 text-slate-300" />
                  <p className="text-sm font-medium text-slate-600">No active loans</p>
                  <p className="mt-1 text-xs text-slate-400">
                    All copies of this title are currently available.
                  </p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {bookLoans.map(loan => {
                    const status = loanStatus(loan)
                    return (
                      <li
                        key={loan.id}
                        className="flex items-center gap-3 rounded-xl border border-surface-200 px-3 py-2.5"
                      >
                        <PersonAvatar name={loan.student?.fullName} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-slate-800">
                            {loan.student?.fullName || 'Unknown learner'}
                          </p>
                          <p className="truncate text-xs text-slate-400">
                            {loan.student?.admissionNo || '—'} · Due {formatDateOnly(loan.dueDate)}
                          </p>
                        </div>
                        <Badge variant={status.variant}>{status.label}</Badge>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </>
        )}
      </DetailDrawer>

      <Modal
        isOpen={bookModal}
        onClose={() => setBookModal(false)}
        title="Add book"
        actions={[
          <Button key="cancel" variant="secondary" onClick={() => setBookModal(false)} disabled={savingBook}>Cancel</Button>,
          <Button key="save" type="submit" form="book-form" disabled={savingBook}>
            {savingBook ? 'Saving…' : 'Add Book'}
          </Button>,
        ]}
      >
        <form id="book-form" onSubmit={handleCreateBook} className="space-y-4">
          <ErrorBanner onClose={() => setBookError('')}>{bookError}</ErrorBanner>
          <Input
            label="Title"
            required
            value={bookForm.title}
            onChange={event => setBookForm(current => ({ ...current, title: event.target.value }))}
            placeholder="Book title"
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Author"
              value={bookForm.author}
              onChange={event => setBookForm(current => ({ ...current, author: event.target.value }))}
              placeholder="Optional"
            />
            <Input
              label="ISBN"
              value={bookForm.isbn}
              onChange={event => setBookForm(current => ({ ...current, isbn: event.target.value }))}
              placeholder="Optional"
            />
          </div>
          <Input
            label="Copies"
            type="number"
            min="1"
            step="1"
            required
            value={bookForm.copies}
            onChange={event => setBookForm(current => ({ ...current, copies: event.target.value }))}
            hint="How many copies are being added to the library"
          />
        </form>
      </Modal>

      <Modal
        isOpen={loanModal}
        onClose={() => setLoanModal(false)}
        title="Loan book"
        actions={[
          <Button key="cancel" variant="secondary" onClick={() => setLoanModal(false)} disabled={savingLoan}>Cancel</Button>,
          <Button key="save" type="submit" form="loan-form" disabled={savingLoan}>
            {savingLoan ? 'Loaning…' : 'Loan Book'}
          </Button>,
        ]}
      >
        <form id="loan-form" onSubmit={handleLoanBook} className="space-y-4">
          <ErrorBanner onClose={() => setLoanError('')}>{loanError}</ErrorBanner>
          <SearchSelect
            label="Book"
            required
            value={loanForm.bookId}
            onChange={value => setLoanForm(current => ({ ...current, bookId: value }))}
            options={availableBookOptions}
            placeholder="Search available books…"
          />
          <StudentPicker
            label="Learner"
            required
            value={loanForm.studentId}
            onChange={value => setLoanForm(current => ({ ...current, studentId: value }))}
          />
          <Input
            label="Due date"
            type="date"
            required
            min={tomorrowLocalISO()}
            value={loanForm.dueDate}
            onChange={event => setLoanForm(current => ({ ...current, dueDate: event.target.value }))}
            hint="Must be a date after today"
          />
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(returnTarget)}
        onClose={() => { if (!returning) setReturnTarget(null) }}
        title="Mark book as returned?"
        size="sm"
        actions={[
          <Button key="cancel" variant="secondary" onClick={() => setReturnTarget(null)} disabled={returning}>Cancel</Button>,
          <Button key="confirm" type="submit" form="return-book-form" disabled={returning}>
            {returning ? 'Returning…' : 'Mark Returned'}
          </Button>,
        ]}
      >
        <form
          id="return-book-form"
          onSubmit={(event) => { event.preventDefault(); handleReturnBook() }}
          className="space-y-4"
        >
          <ErrorBanner onClose={() => setReturnError('')}>{returnError}</ErrorBanner>
          <p className="text-sm text-slate-600">
            <span className="font-medium text-slate-800">{returnTarget?.book?.title || 'This book'}</span>
            {' '}borrowed by{' '}
            <span className="font-medium text-slate-800">
              {returnTarget?.student?.fullName || 'this learner'}
            </span>
            {' '}will be marked as returned and added back to available stock.
          </p>
        </form>
      </Modal>
    </div>
    </Layout>
  )
}
