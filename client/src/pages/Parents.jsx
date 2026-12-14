import { useState, useEffect, useCallback, useRef } from 'react'
import Layout from '../components/Layout'
import { Card, Button, Input, Select, Modal, EmptyState, SkeletonTable, PageHeader, Badge, ConfirmModal } from '../components/ui'
import Pagination from '../components/Pagination'
import {
  ActiveFilters,
  DetailDrawer,
  DirectorySearch,
  ErrorBanner,
  InfoField,
  PasswordField,
  PersonAvatar,
  formatClassLabel,
} from '../components/directory'
import { parentAPI, studentAPI, userAPI, apiErrorMessage } from '../api'
import { notifySuccess } from '../utils/toast'
import { Plus, Edit2, Trash2, Users, Link2, Eye, Loader2 } from 'lucide-react'

const EMPTY_FORM = { fullName: '', email: '', phone: '', occupation: '', password: '' }
const PAGE_SIZE = 20
const LINK_PAGE_SIZE = 10
const ICON_ACTION = 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors'

export default function Parents() {
  const [parents, setParents] = useState([])
  const [pagination, setPagination] = useState({ total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [linkedFilter, setLinkedFilter] = useState('')
  const [page, setPage] = useState(1)

  const [showModal, setShowModal] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [modalError, setModalError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const [detailId, setDetailId] = useState(null)
  const [detailParent, setDetailParent] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const detailRequestRef = useRef(0)

  const [showLinkModal, setShowLinkModal] = useState(false)
  const [linkingParent, setLinkingParent] = useState(null)
  const [selectedStudentIds, setSelectedStudentIds] = useState([])
  const [linkSearch, setLinkSearch] = useState('')
  const [debouncedLinkSearch, setDebouncedLinkSearch] = useState('')
  const [linkStudents, setLinkStudents] = useState([])
  const [linkPagination, setLinkPagination] = useState({ total: 0 })
  const [linkPage, setLinkPage] = useState(1)
  const [linkLoading, setLinkLoading] = useState(false)
  const [linkError, setLinkError] = useState('')
  const [linksSaving, setLinksSaving] = useState(false)

  useEffect(() => {
    const timeout = setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timeout)
  }, [search])

  const fetchParents = useCallback(async () => {
    try {
      setLoading(true)
      setError('')
      const params = { page, limit: PAGE_SIZE }
      if (debouncedSearch) params.search = debouncedSearch
      if (linkedFilter) params.linked = linkedFilter
      const { data } = await parentAPI.getAll(params)
      const payload = data.data ?? {}
      const records = payload.parents ?? (Array.isArray(payload) ? payload : [])
      const total = Number(payload.total ?? records.length)
      const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

      setParents(records)
      setPagination({ total })
      if (page > totalPages) setPage(totalPages)
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to load parents.'))
    } finally {
      setLoading(false)
    }
  }, [page, debouncedSearch, linkedFilter])

  useEffect(() => { fetchParents() }, [fetchParents])

  useEffect(() => {
    if (!showLinkModal) return undefined
    const timeout = setTimeout(() => {
      setDebouncedLinkSearch(linkSearch.trim())
      setLinkPage(1)
    }, 300)
    return () => clearTimeout(timeout)
  }, [linkSearch, showLinkModal])

  useEffect(() => {
    if (!showLinkModal || !linkingParent) return undefined
    let active = true
    const load = async () => {
      try {
        setLinkLoading(true)
        setLinkError('')
        const params = { page: linkPage, limit: LINK_PAGE_SIZE }
        if (debouncedLinkSearch) params.search = debouncedLinkSearch
        const { data } = await studentAPI.getAll(params)
        if (!active) return
        const payload = data.data ?? {}
        const records = payload.students ?? (Array.isArray(payload) ? payload : [])
        const total = Number(payload.total ?? records.length)
        const totalPages = Math.max(1, Math.ceil(total / LINK_PAGE_SIZE))
        setLinkStudents(records)
        setLinkPagination({ total })
        if (linkPage > totalPages) setLinkPage(totalPages)
      } catch (err) {
        if (active) setLinkError(apiErrorMessage(err, 'Failed to load students.'))
      } finally {
        if (active) setLinkLoading(false)
      }
    }
    load()
    return () => { active = false }
  }, [showLinkModal, linkingParent, linkPage, debouncedLinkSearch])

  const hasFilters = Boolean(debouncedSearch || linkedFilter)

  const clearFilters = () => {
    setSearch('')
    setDebouncedSearch('')
    setLinkedFilter('')
    setPage(1)
  }

  const activeFilters = [
    ...(debouncedSearch ? [{ key: 'search', label: `Search: "${debouncedSearch}"`, onRemove: () => setSearch('') }] : []),
    ...(linkedFilter ? [{
      key: 'linked',
      label: linkedFilter === 'linked' ? 'With linked children' : 'No linked children',
      onRemove: () => { setLinkedFilter(''); setPage(1) },
    }] : []),
  ]

  const openDetail = useCallback(async (id) => {
    const requestId = ++detailRequestRef.current
    setDetailId(id)
    setDetailParent(null)
    setDetailError('')
    setDetailLoading(true)
    try {
      const { data } = await parentAPI.getDetails(id)
      if (detailRequestRef.current !== requestId) return
      setDetailParent(data.data ?? null)
    } catch (err) {
      if (detailRequestRef.current !== requestId) return
      setDetailError(apiErrorMessage(err, 'Failed to load parent details.'))
    } finally {
      if (detailRequestRef.current === requestId) setDetailLoading(false)
    }
  }, [])

  const closeDetail = () => {
    detailRequestRef.current += 1
    setDetailId(null)
    setDetailParent(null)
    setDetailError('')
    setDetailLoading(false)
  }

  const openModal = (parent = null) => {
    setModalError('')
    if (parent) {
      setEditingId(parent.id)
      setForm({
        fullName: parent.fullName ?? '',
        email: parent.email ?? '',
        phone: parent.phone ?? '',
        occupation: parent.occupation ?? '',
        password: '',
      })
    } else {
      setEditingId(null)
      setForm(EMPTY_FORM)
    }
    setShowModal(true)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (saving) return
    setModalError('')
    setSaving(true)
    let createdUserId = null
    try {
      if (editingId) {
        await parentAPI.update(editingId, {
          fullName: form.fullName,
          email: form.email,
          phone: form.phone,
          occupation: form.occupation,
        })
      } else {
        const userRes = await userAPI.create({
          fullName: form.fullName,
          email: form.email,
          password: form.password,
          role: 'PARENT',
        })
        createdUserId = userRes.data?.data?.id ?? null
        if (!createdUserId) throw new Error('Could not create the parent login account.')
        await parentAPI.create({
          fullName: form.fullName,
          email: form.email,
          phone: form.phone,
          ...(form.occupation.trim() ? { occupation: form.occupation.trim() } : {}),
          userId: createdUserId,
        })
        createdUserId = null
      }
      notifySuccess(editingId ? 'Parent updated successfully.' : 'Parent added successfully.')
      setShowModal(false)
      await fetchParents()
    } catch (err) {
      if (createdUserId) {
        try {
          await userAPI.delete(createdUserId)
        } catch {
          // Cleanup is best-effort; keep the original save error.
        }
      }
      setModalError(apiErrorMessage(err, 'Failed to save parent.'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await parentAPI.delete(deleteTarget.id)
      notifySuccess('Parent deleted successfully.')
      setDeleteTarget(null)
      await fetchParents()
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to delete parent.'))
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  const openLinkModal = (parent) => {
    setLinkingParent(parent)
    setSelectedStudentIds((parent.students ?? []).map(student => student.id))
    setLinkSearch('')
    setDebouncedLinkSearch('')
    setLinkPage(1)
    setLinkError('')
    setShowLinkModal(true)
  }

  const closeLinkModal = () => {
    if (linksSaving) return
    setShowLinkModal(false)
    setLinkingParent(null)
    setLinkError('')
  }

  const toggleStudent = (id) => {
    setSelectedStudentIds(current => (
      current.includes(id) ? current.filter(item => item !== id) : [...current, id]
    ))
  }

  const handleSaveLinks = async () => {
    if (!linkingParent || linksSaving) return
    setLinksSaving(true)
    setLinkError('')
    try {
      await parentAPI.linkStudents(linkingParent.id, { studentIds: selectedStudentIds })
      notifySuccess('Student links updated successfully.')
      setShowLinkModal(false)
      setLinkingParent(null)
      await fetchParents()
    } catch (err) {
      setLinkError(apiErrorMessage(err, 'Failed to save student links.'))
    } finally {
      setLinksSaving(false)
    }
  }

  const renderActions = (parent) => (
    <div className="flex items-center gap-1" onClick={event => event.stopPropagation()}>
      <button
        type="button"
        onClick={() => openDetail(parent.id)}
        aria-label={`View ${parent.fullName}`}
        title="View details"
        className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
      >
        <Eye className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => openLinkModal(parent)}
        aria-label={`Manage students linked to ${parent.fullName}`}
        title="Manage linked students"
        className={`${ICON_ACTION} hover:bg-emerald-50 hover:text-emerald-600`}
      >
        <Link2 className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => openModal(parent)}
        aria-label={`Edit ${parent.fullName}`}
        title="Edit parent"
        className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
      >
        <Edit2 className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => setDeleteTarget(parent)}
        aria-label={`Delete ${parent.fullName}`}
        title="Delete parent"
        className={`${ICON_ACTION} hover:bg-red-50 hover:text-red-600`}
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  )

  const detailChildren = detailParent?.students ?? []

  return (
    <Layout>
      <div className="space-y-6">
        <PageHeader
          title="Parents & Guardians"
          subtitle={`${pagination.total} ${hasFilters ? 'matching parent' : 'registered parent'}${pagination.total === 1 ? '' : 's'}`}
          actions={<Button onClick={() => openModal()}><Plus className="h-4 w-4" />Add Parent</Button>}
        />

        <ErrorBanner onClose={() => setError('')}>{error}</ErrorBanner>

        <Card>
          <div className="mb-5 space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
              <DirectorySearch
                value={search}
                onChange={setSearch}
                placeholder="Search by name, email, or phone…"
              />
              <div className="sm:w-60">
                <Select
                  label="Linked students"
                  value={linkedFilter}
                  placeholder="All parents"
                  options={[
                    { value: 'linked', label: 'With linked children' },
                    { value: 'unlinked', label: 'No linked children' },
                  ]}
                  onChange={event => { setLinkedFilter(event.target.value); setPage(1) }}
                />
              </div>
            </div>
            <ActiveFilters filters={activeFilters} onClearAll={hasFilters ? clearFilters : undefined} />
          </div>

          {loading ? <SkeletonTable rows={6} cols={5} /> : parents.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No parents found"
              description={hasFilters ? 'Try changing or clearing your filters.' : 'Add your first parent or guardian to get started.'}
              action={hasFilters
                ? <Button variant="secondary" onClick={clearFilters}>Clear filters</Button>
                : <Button onClick={() => openModal()}><Plus className="h-4 w-4" />Add Parent</Button>}
            />
          ) : (
            <>
              <div className="table-wrapper hidden md:block">
                <table className="data-table">
                  <thead><tr>
                    <th>Parent / Guardian</th>
                    <th>Phone</th>
                    <th>Occupation</th>
                    <th>Linked Children</th>
                    <th className="text-right">Actions</th>
                  </tr></thead>
                  <tbody>
                    {parents.map(parent => {
                      const children = parent.students ?? []
                      return (
                        <tr key={parent.id} className="cursor-pointer" onClick={() => openDetail(parent.id)}>
                          <td>
                            <div className="flex min-w-[190px] items-center gap-3">
                              <PersonAvatar name={parent.fullName} />
                              <div className="min-w-0">
                                <p className="truncate font-medium text-slate-800">{parent.fullName}</p>
                                <p className="truncate text-xs text-slate-400">{parent.email}</p>
                              </div>
                            </div>
                          </td>
                          <td className="text-slate-600">{parent.phone ?? <span className="italic text-slate-300">—</span>}</td>
                          <td className="text-slate-500">{parent.occupation || <span className="italic text-slate-300">—</span>}</td>
                          <td>
                            {children.length === 0 ? (
                              <span className="text-xs italic text-slate-300">None linked</span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {children.slice(0, 2).map(child => (
                                  <Badge key={child.id} variant="brand">{child.fullName}</Badge>
                                ))}
                                {children.length > 2 && (
                                  <Badge variant="gray">+{children.length - 2} more</Badge>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="text-right">{renderActions(parent)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 md:hidden">
                {parents.map(parent => {
                  const children = parent.students ?? []
                  return (
                    <div
                      key={parent.id}
                      className="cursor-pointer rounded-xl border border-surface-200 p-4 transition-colors hover:border-brand-200 hover:bg-brand-50/20"
                      onClick={() => openDetail(parent.id)}
                    >
                      <div className="flex items-start gap-3">
                        <PersonAvatar name={parent.fullName} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-slate-800">{parent.fullName}</p>
                          <p className="truncate text-xs text-slate-500">{parent.email}</p>
                        </div>
                        {renderActions(parent)}
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2 pl-[3.25rem]">
                        <Badge variant="gray">{children.length} {children.length === 1 ? 'child' : 'children'}</Badge>
                        {children.slice(0, 2).map(child => (
                          <Badge key={child.id} variant="brand">{child.fullName}</Badge>
                        ))}
                        {children.length > 2 && <Badge variant="gray">+{children.length - 2} more</Badge>}
                      </div>
                      <p className="mt-2 pl-[3.25rem] text-xs text-slate-500">
                        {parent.phone ?? '—'}{parent.occupation ? ` · ${parent.occupation}` : ''}
                      </p>
                    </div>
                  )
                })}
              </div>
            </>
          )}

          {!loading && parents.length > 0 && (
            <Pagination
              totalItems={pagination.total}
              currentPage={page}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
            />
          )}
        </Card>
      </div>

      <Modal
        isOpen={showModal}
        onClose={() => !saving && setShowModal(false)}
        title={editingId ? 'Edit Parent' : 'Add Parent'}
        size="lg"
        actions={[
          <Button key="c" variant="secondary" onClick={() => setShowModal(false)} disabled={saving}>Cancel</Button>,
          <Button key="s" type="submit" form="parent-form" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Update Parent' : 'Add Parent'}</Button>,
        ]}
      >
        {modalError && <div className="mb-4"><ErrorBanner onClose={() => setModalError('')}>{modalError}</ErrorBanner></div>}
        {!editingId ? (
          <div className="mb-4 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-700">
            This creates a school-scoped parent login account. They sign in with this email and the password you set.
          </div>
        ) : (
          <div className="mb-4 rounded-xl border border-surface-200 bg-surface-50 px-4 py-3 text-sm text-slate-600">
            Updating the name or email also updates this parent&apos;s login account.
          </div>
        )}
        <form id="parent-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Full Name"
              value={form.fullName}
              onChange={event => setForm({ ...form, fullName: event.target.value })}
              required
              placeholder="e.g. Grace Mwangi"
            />
            <Input
              label="Email Address"
              type="email"
              value={form.email}
              onChange={event => setForm({ ...form, email: event.target.value })}
              required
              placeholder="e.g. grace@email.com"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Phone Number"
              value={form.phone}
              onChange={event => setForm({ ...form, phone: event.target.value })}
              required
              placeholder="e.g. 0712345678"
            />
            <Input
              label="Occupation (optional)"
              value={form.occupation}
              onChange={event => setForm({ ...form, occupation: event.target.value })}
              placeholder="e.g. Teacher, Farmer, Trader"
            />
          </div>
          {!editingId && (
            <PasswordField
              label="Login Password"
              value={form.password}
              onChange={event => setForm({ ...form, password: event.target.value })}
              required
              minLength={10}
              placeholder="At least 10 characters"
              hint="The parent will use this password to sign in. There is no default password."
            />
          )}
        </form>
      </Modal>

      <Modal
        isOpen={showLinkModal}
        onClose={closeLinkModal}
        title={`Manage Linked Students${linkingParent ? ` — ${linkingParent.fullName}` : ''}`}
        size="lg"
        actions={[
          <Button key="c" variant="secondary" onClick={closeLinkModal} disabled={linksSaving}>Cancel</Button>,
          <Button key="s" onClick={handleSaveLinks} disabled={linksSaving}>{linksSaving ? 'Saving…' : 'Save Links'}</Button>,
        ]}
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-500">
            Search and select the learners that belong to <strong>{linkingParent?.fullName}</strong>. Unchecking a learner unlinks them from this parent.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3">
            <span className="text-sm font-medium text-brand-800">{selectedStudentIds.length} selected</span>
            <span className="text-xs text-brand-700">Existing links stay selected while you search.</span>
          </div>
          <DirectorySearch
            value={linkSearch}
            onChange={setLinkSearch}
            placeholder="Search by name or admission no…"
            className=""
          />
          {linkError && <ErrorBanner onClose={() => setLinkError('')}>{linkError}</ErrorBanner>}
          {linkLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin text-brand-600" />Loading students…
            </div>
          ) : linkStudents.length === 0 ? (
            <p className="rounded-xl border border-dashed border-surface-300 px-4 py-8 text-center text-sm text-slate-400">
              {debouncedLinkSearch ? `No students match "${debouncedLinkSearch}".` : 'No students found. Add students first.'}
            </p>
          ) : (
            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {linkStudents.map(student => {
                const checked = selectedStudentIds.includes(student.id)
                const linkedToOther = student.parentId && student.parentId !== linkingParent?.id
                return (
                  <label
                    key={student.id}
                    className={`flex items-center gap-3 rounded-xl border p-3 transition-all ${
                      checked ? 'border-brand-300 bg-brand-50' : 'border-surface-200 bg-white hover:border-brand-200'
                    } ${linkedToOther ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
                  >
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-brand-600"
                      checked={checked}
                      disabled={linkedToOther}
                      onChange={() => toggleStudent(student.id)}
                    />
                    <PersonAvatar name={student.fullName} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-800">{student.fullName}</p>
                      <p className="truncate text-xs text-slate-400">
                        {student.admissionNo} · {student.class ? formatClassLabel(student.class) : 'Unassigned class'}
                      </p>
                      {linkedToOther && (
                        <p className="text-xs text-amber-600">Already linked to another parent</p>
                      )}
                    </div>
                    {checked && <Badge variant="brand">Selected</Badge>}
                  </label>
                )
              })}
            </div>
          )}
          {!linkLoading && linkPagination.total > LINK_PAGE_SIZE && (
            <Pagination
              totalItems={linkPagination.total}
              currentPage={linkPage}
              pageSize={LINK_PAGE_SIZE}
              onPageChange={setLinkPage}
            />
          )}
        </div>
      </Modal>

      <DetailDrawer
        open={Boolean(detailId)}
        onClose={closeDetail}
        title={detailParent?.fullName ?? 'Parent details'}
        subtitle={detailParent?.email ?? null}
        leading={detailParent ? <PersonAvatar name={detailParent.fullName} size="lg" /> : null}
        footer={(
          <>
            <Button variant="secondary" onClick={closeDetail}>Close</Button>
            {detailParent && (
              <>
                <Button
                  variant="secondary"
                  onClick={() => { const parent = detailParent; closeDetail(); openLinkModal(parent) }}
                >
                  <Link2 className="h-4 w-4" />Manage Students
                </Button>
                <Button onClick={() => { const parent = detailParent; closeDetail(); openModal(parent) }}>
                  <Edit2 className="h-4 w-4" />Edit Parent
                </Button>
              </>
            )}
          </>
        )}
      >
        {detailLoading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-brand-600" />Loading parent details…
          </div>
        ) : detailError ? (
          <div className="space-y-3">
            <ErrorBanner onClose={() => setDetailError('')}>{detailError}</ErrorBanner>
            <Button variant="secondary" size="sm" onClick={() => openDetail(detailId)}>Try again</Button>
          </div>
        ) : detailParent ? (
          <>
            <div className="grid grid-cols-2 gap-4 rounded-xl border border-surface-200 bg-surface-50 p-4">
              <InfoField label="Phone">{detailParent.phone}</InfoField>
              <InfoField label="Occupation">{detailParent.occupation}</InfoField>
              <InfoField label="Email">{detailParent.email}</InfoField>
              <InfoField label="Login Role">{detailParent.user?.role ?? 'PARENT'}</InfoField>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-700">Linked Children</h3>
                <Badge variant="gray">{detailChildren.length}</Badge>
              </div>
              {detailChildren.length === 0 ? (
                <p className="rounded-xl border border-dashed border-surface-300 px-4 py-5 text-sm text-slate-400">
                  No students are linked to this parent yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {detailChildren.map(child => (
                    <div key={child.id} className="flex items-center gap-3 rounded-xl border border-surface-200 p-3">
                      <PersonAvatar name={child.fullName} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-800">{child.fullName}</p>
                        <p className="truncate text-xs text-slate-400">
                          {child.admissionNo} · {child.class ? formatClassLabel(child.class) : 'Unassigned class'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : null}
      </DetailDrawer>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Parent"
        message={`This will remove ${deleteTarget?.fullName ?? 'this parent'} and unlink their children. The linked login account (if any) remains in Users. This cannot be undone.`}
        confirmLabel="Delete Parent"
      />
    </Layout>
  )
}
