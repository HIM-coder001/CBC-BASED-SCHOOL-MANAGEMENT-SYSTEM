import { useEffect, useMemo, useRef, useState } from 'react'
import { X, Search, ChevronDown, Check, AlertCircle, Eye, EyeOff, Loader2 } from 'lucide-react'
import { studentAPI, apiErrorMessage } from '../api'
import { Button } from './ui'

const AVATAR_TONES = [
  'bg-brand-100 text-brand-700',
  'bg-emerald-100 text-emerald-700',
  'bg-amber-100 text-amber-700',
  'bg-violet-100 text-violet-700',
  'bg-rose-100 text-rose-700',
  'bg-sky-100 text-sky-700',
]

export const gradeKey = (grade) => String(grade ?? '').trim().toLowerCase().replace(/^grade\s*/, '')

export const formatGrade = (grade) => {
  const raw = String(grade ?? '').trim()
  if (!raw) return 'Unassigned'
  if (raw.toLowerCase() === 'unassigned') return 'Unassigned'
  const numbered = raw.match(/^grade\s*(.+)$/i)
  return numbered ? `Grade ${numbered[1]}` : `Grade ${raw}`
}

export const formatClassLabel = (klass) => {
  const name = String(klass?.name ?? '').trim()
  const grade = formatGrade(klass?.grade)
  if (!name) return grade === 'Unassigned' ? 'Unassigned class' : grade
  if (grade !== 'Unassigned' && name.toLowerCase().includes(grade.toLowerCase())) return name
  return grade === 'Unassigned' ? name : `${name} — ${grade}`
}

export const initialsFor = (name) => {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

const avatarTone = (name) => {
  const value = String(name ?? '')
  let sum = 0
  for (let i = 0; i < value.length; i++) sum += value.charCodeAt(i)
  return AVATAR_TONES[sum % AVATAR_TONES.length]
}

export function PersonAvatar({ name, size = 'md', className = '' }) {
  const sizes = {
    sm: 'h-8 w-8 text-[11px]',
    md: 'h-10 w-10 text-xs',
    lg: 'h-14 w-14 text-base',
  }
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${sizes[size] ?? sizes.md} ${avatarTone(name)} ${className}`}
    >
      {initialsFor(name)}
    </span>
  )
}

export function DirectorySearch({ value, onChange, placeholder = 'Search…', className = 'sm:max-w-xs' }) {
  return (
    <div className={`relative w-full ${className}`}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        className="input-field pl-9 pr-9"
        placeholder={placeholder}
        aria-label={placeholder}
        value={value}
        onChange={event => onChange(event.target.value)}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-surface-100 hover:text-slate-600"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )
}

export function ErrorBanner({ children, onClose }) {
  if (!children) return null
  return (
    <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="flex-1">{children}</span>
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Dismiss error" className="shrink-0 opacity-60 hover:opacity-100">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  )
}

export function PasswordField({
  label,
  value,
  onChange,
  required = false,
  minLength = 10,
  placeholder = 'At least 10 characters',
  hint,
  error,
  autoComplete = 'new-password',
  disabled = false,
}) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="space-y-1.5">
      {label && (
        <label className="block text-sm font-medium text-slate-700">
          {label}{required && <span className="ml-0.5 text-red-500">*</span>}
        </label>
      )}
      <div className="relative">
        <input
          className={`input-field pr-10 ${error ? 'border-red-400' : ''}`}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          required={required}
          minLength={minLength}
          placeholder={placeholder}
          autoComplete={autoComplete}
          disabled={disabled}
        />
        <button
          type="button"
          onClick={() => setVisible(current => !current)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          disabled={disabled}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-surface-100 hover:text-slate-600 disabled:opacity-50"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {error && <p className="text-xs text-red-500">{error}</p>}
      {hint && !error && <p className="text-xs text-slate-400">{hint}</p>}
    </div>
  )
}

export function ActiveFilters({ filters = [], onClearAll }) {
  if (filters.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Active filters</span>
      {filters.map(filter => (
        <span
          key={filter.key}
          className="inline-flex items-center gap-1 rounded-full border border-brand-200 bg-brand-50 py-1 pl-2.5 pr-1 text-xs font-medium text-brand-700"
        >
          {filter.label}
          <button
            type="button"
            onClick={filter.onRemove}
            aria-label={`Remove ${filter.label} filter`}
            className="rounded-full p-0.5 hover:bg-brand-100"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      {onClearAll && (
        <button type="button" onClick={onClearAll} className="text-xs font-medium text-slate-500 underline hover:text-slate-700">
          Clear all
        </button>
      )}
    </div>
  )
}

export function SelectionBar({ count, onClear, onDelete, deleting = false }) {
  if (count <= 0) return null
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2.5 text-sm">
      <span className="font-medium text-brand-800">{count} selected</span>
      <div className="flex items-center gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onClear} disabled={deleting}>
          Clear selection
        </Button>
        <Button type="button" variant="danger" size="sm" onClick={onDelete} disabled={deleting}>
          Delete selected
        </Button>
      </div>
    </div>
  )
}

export function DetailDrawer({ open, onClose, title, subtitle, leading, children, footer }) {
  useEffect(() => {
    if (!open) return undefined
    const handler = (event) => { if (event.key === 'Escape') onClose?.() }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title ? `${title} details` : 'Details'}
        className="relative flex h-full w-full flex-col bg-white shadow-modal sm:max-w-md"
      >
        <div className="flex items-start justify-between gap-3 border-b border-surface-200 px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            {leading}
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-slate-800">{title}</h2>
              {subtitle && <p className="mt-0.5 truncate text-sm text-slate-500">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="shrink-0 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-surface-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">{children}</div>
        {footer && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-surface-200 px-5 py-4">
            {footer}
          </div>
        )}
      </aside>
    </div>
  )
}

export function InfoField({ label, children }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <div className="mt-1 break-words text-sm text-slate-700">
        {children ?? <span className="italic text-slate-300">—</span>}
      </div>
    </div>
  )
}

export function StudentPicker({
  label,
  required = false,
  value,
  onChange,
  placeholder = 'Search learner by name or admission no…',
  disabled = false,
  error,
  selectedLabel = '',
}) {
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [open, setOpen] = useState(false)
  const [options, setOptions] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [selected, setSelected] = useState(() => {
    if (value == null || value === '') return null
    return { id: String(value), label: selectedLabel || `Learner #${value}`, sublabel: '' }
  })
  const ref = useRef(null)
  const requestRef = useRef(0)
  const valueKey = value == null || value === '' ? '' : String(value)

  useEffect(() => {
    if (!valueKey) {
      setSelected(null)
      return
    }
    setSelected(prev => {
      if (prev && String(prev.id) === valueKey) return prev
      return { id: valueKey, label: selectedLabel || `Learner #${valueKey}`, sublabel: '' }
    })
  }, [valueKey, selectedLabel])

  useEffect(() => {
    const handler = (event) => {
      if (ref.current && !ref.current.contains(event.target)) {
        setOpen(false)
        setQuery('')
        setDebounced('')
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  useEffect(() => {
    if (!open) return undefined
    const timer = setTimeout(() => setDebounced(query.trim()), 300)
    return () => clearTimeout(timer)
  }, [query, open])

  useEffect(() => {
    if (!open) return undefined
    let cancelled = false
    const requestId = ++requestRef.current
    const load = async () => {
      setLoading(true)
      setLoadError('')
      try {
        const params = { page: 1, limit: 25 }
        if (debounced) params.search = debounced
        const { data } = await studentAPI.getAll(params)
        if (cancelled || requestId !== requestRef.current) return
        const payload = data?.data
        const list = payload?.students ?? (Array.isArray(payload) ? payload : [])
        setOptions(list)
        setTotal(Number(payload?.total ?? list.length))
      } catch (err) {
        if (cancelled || requestId !== requestRef.current) return
        setOptions([])
        setTotal(0)
        setLoadError(apiErrorMessage(err, 'Failed to load learners.'))
      } finally {
        if (!cancelled && requestId === requestRef.current) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [open, debounced, reloadKey])

  const closeDropdown = () => {
    setOpen(false)
    setQuery('')
    setDebounced('')
  }

  const handleSelect = (student) => {
    const id = String(student.id)
    const label = student.fullName ?? `Learner #${id}`
    const sublabel = [
      student.admissionNo,
      student.class ? formatClassLabel(student.class) : '',
    ].filter(Boolean).join(' · ')
    setSelected({ id, label, sublabel })
    onChange(id, student)
    closeDropdown()
  }

  const handleClear = (event) => {
    event.stopPropagation()
    setSelected(null)
    onChange('')
    closeDropdown()
  }

  return (
    <div className="space-y-1.5" ref={ref}>
      {label && (
        <label className="block text-sm font-medium text-slate-700">
          {label}{required && <span className="ml-0.5 text-red-500">*</span>}
        </label>
      )}
      <div className="relative">
        <div
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          tabIndex={disabled ? -1 : 0}
          onClick={() => !disabled && setOpen(current => !current)}
          onKeyDown={event => {
            if (disabled) return
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              setOpen(current => !current)
            }
            if (event.key === 'Escape') closeDropdown()
          }}
          className={`input-field flex cursor-pointer select-none items-center justify-between gap-2 ${
            disabled ? 'cursor-not-allowed bg-surface-100 opacity-60' : 'hover:border-brand-400'
          } ${error ? 'border-red-400' : ''}`}
        >
          {open ? (
            <input
              autoFocus
              className="min-w-0 flex-1 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
              placeholder={placeholder}
              value={query}
              onChange={event => setQuery(event.target.value)}
              onClick={event => event.stopPropagation()}
              onKeyDown={event => { if (event.key === 'Escape') closeDropdown() }}
            />
          ) : (
            <span className="min-w-0 flex-1 truncate">
              <span className={`block truncate text-sm ${selected ? 'text-slate-800' : 'text-slate-400'}`}>
                {selected ? selected.label : placeholder}
              </span>
              {selected?.sublabel && (
                <span className="block truncate text-xs text-slate-400">{selected.sublabel}</span>
              )}
            </span>
          )}
          <span className="flex shrink-0 items-center gap-1">
            {selected && !open && !disabled && (
              <button
                type="button"
                onClick={handleClear}
                aria-label={`Clear ${label ?? 'learner'}`}
                className="rounded p-0.5 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
          </span>
        </div>

        {open && (
          <div className="absolute z-50 mt-1 w-full overflow-hidden rounded-xl border border-surface-200 bg-white shadow-modal">
            {loading ? (
              <div className="flex items-center gap-2 px-4 py-3 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Searching learners…
              </div>
            ) : loadError ? (
              <div className="px-4 py-3 text-sm text-red-600">
                <p>{loadError}</p>
                <button
                  type="button"
                  onClick={() => setReloadKey(key => key + 1)}
                  className="mt-1 text-xs font-medium underline hover:text-red-700"
                >
                  Try again
                </button>
              </div>
            ) : options.length === 0 ? (
              <p className="px-4 py-3 text-sm text-slate-400">
                {query.trim() ? `No learners found for "${query.trim()}"` : 'No learners available'}
              </p>
            ) : (
              <>
                <ul role="listbox" className="max-h-56 overflow-y-auto py-1">
                  {options.map(student => {
                    const isSelected = String(student.id) === String(value)
                    const sublabel = [
                      student.admissionNo,
                      student.class ? formatClassLabel(student.class) : '',
                    ].filter(Boolean).join(' · ')
                    return (
                      <li
                        key={student.id}
                        role="option"
                        aria-selected={isSelected}
                        tabIndex={0}
                        onClick={() => handleSelect(student)}
                        onKeyDown={event => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            handleSelect(student)
                          }
                        }}
                        className={`flex cursor-pointer items-center gap-2 px-4 py-2.5 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-400 ${
                          isSelected ? 'bg-brand-50 text-brand-700' : 'text-slate-700 hover:bg-surface-50'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className={`truncate ${isSelected ? 'font-medium' : ''}`}>{student.fullName}</p>
                          {sublabel && <p className="truncate text-xs text-slate-400">{sublabel}</p>}
                        </div>
                        {isSelected && <Check className="h-4 w-4 shrink-0" />}
                      </li>
                    )
                  })}
                </ul>
                {total > options.length && (
                  <p className="border-t border-surface-100 px-4 py-2 text-[11px] text-slate-400">
                    Showing {options.length} of {total} learners — keep typing to narrow results.
                  </p>
                )}
              </>
            )}
          </div>
        )}
      </div>
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  )
}

export function SearchSelect({
  label,
  required,
  value,
  onChange,
  options = [],
  placeholder = 'Type to search…',
  disabled = false,
  error,
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    const handler = (event) => {
      if (ref.current && !ref.current.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const selected = options.find(option => String(option.value) === String(value))
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter(option =>
      `${option.label ?? ''} ${option.sublabel ?? ''}`.toLowerCase().includes(q)
    )
  }, [options, query])

  const handleSelect = (option) => {
    onChange(option.value)
    setQuery('')
    setOpen(false)
  }

  const handleClear = (event) => {
    event.stopPropagation()
    onChange('')
    setQuery('')
  }

  return (
    <div className="space-y-1.5" ref={ref}>
      {label && (
        <label className="block text-sm font-medium text-slate-700">
          {label}{required && <span className="ml-0.5 text-red-500">*</span>}
        </label>
      )}
      <div className="relative">
        <div
          role="combobox"
          aria-expanded={open}
          tabIndex={disabled ? -1 : 0}
          onClick={() => !disabled && setOpen(current => !current)}
          onKeyDown={event => {
            if (disabled) return
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              setOpen(current => !current)
            }
            if (event.key === 'Escape') setOpen(false)
          }}
          className={`input-field flex cursor-pointer select-none items-center justify-between gap-2 ${
            disabled ? 'cursor-not-allowed bg-surface-100 opacity-60' : 'hover:border-brand-400'
          } ${error ? 'border-red-400' : ''}`}
        >
          {open ? (
            <input
              autoFocus
              className="min-w-0 flex-1 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
              placeholder={placeholder}
              value={query}
              onChange={event => setQuery(event.target.value)}
              onClick={event => event.stopPropagation()}
              onKeyDown={event => { if (event.key === 'Escape') setOpen(false) }}
            />
          ) : (
            <span className={`min-w-0 flex-1 truncate text-sm ${selected ? 'text-slate-800' : 'text-slate-400'}`}>
              {selected ? selected.label : placeholder}
            </span>
          )}
          <span className="flex shrink-0 items-center gap-1">
            {selected && !open && (
              <button
                type="button"
                onClick={handleClear}
                aria-label={`Clear ${label ?? 'selection'}`}
                className="rounded p-0.5 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
          </span>
        </div>

        {open && (
          <div className="absolute z-50 mt-1 w-full overflow-hidden rounded-xl border border-surface-200 bg-white shadow-modal">
            {filtered.length === 0 ? (
              <p className="px-4 py-3 text-sm text-slate-400">No results for &quot;{query}&quot;</p>
            ) : (
              <ul role="listbox" className="max-h-56 overflow-y-auto py-1">
                {filtered.map(option => {
                  const isSelected = String(option.value) === String(value)
                  return (
                    <li
                      key={option.value}
                      role="option"
                      aria-selected={isSelected}
                      tabIndex={0}
                      onClick={() => handleSelect(option)}
                      onKeyDown={event => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          handleSelect(option)
                        }
                      }}
                      className={`flex cursor-pointer items-center gap-2 px-4 py-2.5 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-400 ${
                        isSelected ? 'bg-brand-50 text-brand-700' : 'text-slate-700 hover:bg-surface-50'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className={`truncate ${isSelected ? 'font-medium' : ''}`}>{option.label}</p>
                        {option.sublabel && <p className="truncate text-xs text-slate-400">{option.sublabel}</p>}
                      </div>
                      {isSelected && <Check className="h-4 w-4 shrink-0" />}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        )}
      </div>
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  )
}
