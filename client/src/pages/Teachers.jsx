import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { Link } from 'react-router-dom'
import Layout from '../components/Layout'
import { Card, Button, Input, Select, Modal, EmptyState, SkeletonTable, PageHeader, Badge, ConfirmModal } from '../components/ui'
import Pagination from '../components/Pagination'
import {
  ActiveFilters,
  DetailDrawer,
  DirectorySearch,
  ErrorBanner,
  InfoField,
  PersonAvatar,
  formatClassLabel,
  formatGrade,
  gradeKey,
} from '../components/directory'
import { teacherAPI, userAPI, classAPI, apiErrorMessage } from '../api'
import { notifySuccess } from '../utils/toast'
import { gradeRank } from '../utils/cbc'
import { Plus, Edit2, Trash2, GraduationCap, Upload, Eye, EyeOff, Loader2 } from 'lucide-react'

const EMPTY_FORM = { tscNo: '', fullName: '', email: '', phone: '', subject: '', classId: '', password: '' }
const PAGE_SIZE = 20
const ICON_ACTION = 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors'

export default function Teachers() {
  const [teachers, setTeachers] = useState([])
  const [classes, setClasses] = useState([])
  const [subjects, setSubjects] = useState([])
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 })
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [modalError, setModalError] = useState('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [classFilter, setClassFilter] = useState('')
  const [subjectFilter, setSubjectFilter] = useState('')
  const [page, setPage] = useState(1)
  const [form, setForm] = useState(EMPTY_FORM)
  const [showPassword, setShowPassword] = useState(false)
  const [deleteId, setDeleteId] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [detailId, setDetailId] = useState(null)
  const [detailTeacher, setDetailTeacher] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const detailRequestRef = useRef(0)

  useEffect(() => {
    const loadClasses = async () => {
      try {
        const { data } = await classAPI.getAll({ limit: 200 })
        setClasses(data.data ?? [])
      } catch (err) {
        setError(apiErrorMessage(err, 'Failed to load classes.'))
      }
    }
    loadClasses()
  }, [])

  useEffect(() => {
    const timeout = setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timeout)
  }, [search])

  const fetchTeachers = useCallback(async () => {
    try {
      setLoading(true)
      setError('')
      const params = { page, limit: PAGE_SIZE }
      if (debouncedSearch) params.search = debouncedSearch
      if (classFilter) params.classId = classFilter
      if (subjectFilter) params.subject = subjectFilter
      const { data } = await teacherAPI.getAll(params)
      const response = data.data ?? {}
      const records = response.teachers ?? (Array.isArray(response) ? response : [])
      const total = Number(response.total ?? records.length)
      const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

      setTeachers(records)
      setPagination({ total, totalPages })
      if (Array.isArray(response.subjects)) setSubjects(response.subjects)
      if (page > totalPages) setPage(totalPages)
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to load teachers.'))
    } finally {
      setLoading(false)
    }
  }, [page, debouncedSearch, classFilter, subjectFilter])

  useEffect(() => { fetchTeachers() }, [fetchTeachers])

  const classMap = useMemo(
    () => Object.fromEntries(classes.map(item => [item.id, item])),
    [classes]
  )

  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => {
      const gradeCompare = gradeRank(a.grade) - gradeRank(b.grade)
        || gradeKey(a.grade).localeCompare(gradeKey(b.grade), undefined, { numeric: true, sensitivity: 'base' })
      return gradeCompare || String(a.name ?? '').localeCompare(String(b.name ?? ''))
    }),
    [classes]
  )

  const allClassOptions = useMemo(
    () => sortedClasses.map(klass => ({ value: String(klass.id), label: formatClassLabel(klass) })),
    [sortedClasses]
  )

  const classFilterOptions = useMemo(
    () => [{ value: 'unassigned', label: 'Unassigned class' }, ...allClassOptions],
    [allClassOptions]
  )

  const subjectOptions = useMemo(
    () => subjects.map(subject => ({ value: subject, label: subject })),
    [subjects]
  )

  const hasFilters = Boolean(debouncedSearch || classFilter || subjectFilter)

  const clearFilters = () => {
    setSearch('')
    setDebouncedSearch('')
    setClassFilter('')
    setSubjectFilter('')
    setPage(1)
  }

  const activeFilters = [
    ...(debouncedSearch ? [{ key: 'search', label: `Search: "${debouncedSearch}"`, onRemove: () => setSearch('') }] : []),
    ...(classFilter ? [{
      key: 'class',
      label: `Class: ${classFilter === 'unassigned' ? 'Unassigned' : classMap[classFilter]?.name ?? 'Selected class'}`,
      onRemove: () => { setClassFilter(''); setPage(1) },
    }] : []),
    ...(subjectFilter ? [{ key: 'subject', label: `Subject: ${subjectFilter}`, onRemove: () => { setSubjectFilter(''); setPage(1) } }] : []),
  ]

  const classFor = (teacher) => classMap[teacher.classId] ?? teacher.class ?? null

  const openModal = (teacher = null) => {
    setModalError('')
    setShowPassword(false)
    if (teacher) {
      setEditingId(teacher.id)
      setForm({
        tscNo: teacher.tscNo ?? '',
        fullName: teacher.fullName ?? '',
        email: teacher.email ?? '',
        phone: teacher.phone ?? '',
        subject: teacher.subject ?? '',
        classId: teacher.classId ? String(teacher.classId) : '',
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
        await teacherAPI.update(editingId, {
          tscNo: form.tscNo,
          fullName: form.fullName,
          email: form.email,
          phone: form.phone,
          subject: form.subject,
          classId: form.classId ? Number(form.classId) : null,
        })
      } else {
        const userRes = await userAPI.create({
          fullName: form.fullName,
          email: form.email,
          password: form.password,
          role: 'TEACHER',
        })
        createdUserId = userRes.data?.data?.id ?? null
        if (!createdUserId) {
          throw new Error('Could not create the teacher login account.')
        }
        await teacherAPI.create({
          tscNo: form.tscNo,
          fullName: form.fullName,
          email: form.email,
          phone: form.phone,
          subject: form.subject,
          userId: createdUserId,
          ...(form.classId ? { classId: Number(form.classId) } : {}),
        })
        createdUserId = null
      }
      notifySuccess(editingId ? 'Teacher updated successfully.' : 'Teacher added successfully.')
      setShowModal(false)
      await fetchTeachers()
    } catch (err) {
      if (createdUserId) {
        try {
          await userAPI.delete(createdUserId)
        } catch {
          // Keep the original save error; cleanup is best-effort.
        }
      }
      setModalError(apiErrorMessage(err, 'Failed to save teacher.'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await teacherAPI.delete(deleteId)
      notifySuccess('Teacher deleted successfully.')
      setDeleteId(null)
      await fetchTeachers()
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to delete teacher.'))
      setDeleteId(null)
    } finally {
      setDeleting(false)
    }
  }

  const openDetail = async (id) => {
    const requestId = ++detailRequestRef.current
    setDetailId(id)
    setDetailTeacher(null)
    setDetailError('')
    setDetailLoading(true)
    try {
      const { data } = await teacherAPI.getById(id)
      if (detailRequestRef.current !== requestId) return
      setDetailTeacher(data.data ?? null)
    } catch (err) {
      if (detailRequestRef.current !== requestId) return
      setDetailError(apiErrorMessage(err, 'Failed to load teacher details.'))
    } finally {
      if (detailRequestRef.current === requestId) setDetailLoading(false)
    }
  }

  const closeDetail = () => {
    detailRequestRef.current += 1
    setDetailId(null)
    setDetailTeacher(null)
    setDetailError('')
    setDetailLoading(false)
  }

  const renderActions = (teacher) => (
    <div className="flex items-center gap-1" onClick={event => event.stopPropagation()}>
      <button
        type="button"
        onClick={() => openDetail(teacher.id)}
        aria-label={`View ${teacher.fullName}`}
        title="View details"
        className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
      >
        <Eye className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => openModal(teacher)}
        aria-label={`Edit ${teacher.fullName}`}
        title="Edit teacher"
        className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
      >
        <Edit2 className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => setDeleteId(teacher.id)}
        aria-label={`Delete ${teacher.fullName}`}
        title="Delete teacher"
        className={`${ICON_ACTION} hover:bg-red-50 hover:text-red-600`}
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  )

  const detailClass = detailTeacher ? classFor(detailTeacher) : null

  return (
    <Layout>
      <div className="space-y-6">
        <PageHeader
          title="Teachers"
          subtitle={`${pagination.total} ${hasFilters ? 'matching staff member' : 'staff member'}${pagination.total === 1 ? '' : 's'}`}
          actions={(
            <div className="flex items-center gap-2 flex-wrap">
              <Link to="/import" className="btn-secondary">
                <Upload className="h-4 w-4" />Import Teachers
              </Link>
              <Button onClick={() => openModal()}><Plus className="h-4 w-4" />Add Teacher</Button>
            </div>
          )}
        />

        <ErrorBanner onClose={() => setError('')}>{error}</ErrorBanner>

        <Card>
          <div className="mb-5 space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
              <DirectorySearch
                value={search}
                onChange={setSearch}
                placeholder="Search by name, TSC no., or subject…"
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:items-end">
                <div className="sm:w-52">
                  <Select
                    label="Class"
                    value={classFilter}
                    placeholder="All classes"
                    options={classFilterOptions}
                    onChange={event => { setClassFilter(event.target.value); setPage(1) }}
                  />
                </div>
                <div className="sm:w-48">
                  <Select
                    label="Subject"
                    value={subjectFilter}
                    placeholder="All subjects"
                    options={subjectOptions}
                    onChange={event => { setSubjectFilter(event.target.value); setPage(1) }}
                  />
                </div>
              </div>
            </div>
            <ActiveFilters filters={activeFilters} onClearAll={hasFilters ? clearFilters : undefined} />
          </div>

          {loading ? <SkeletonTable rows={5} cols={5} /> : teachers.length === 0 ? (
            <EmptyState
              icon={GraduationCap}
              title="No teachers found"
              description={hasFilters ? 'Try changing or clearing your filters.' : 'Add your first teacher to get started.'}
              action={hasFilters
                ? <Button variant="secondary" onClick={clearFilters}>Clear filters</Button>
                : <Button onClick={() => openModal()}><Plus className="h-4 w-4" />Add Teacher</Button>}
            />
          ) : (
            <>
              <div className="table-wrapper hidden md:block">
                <table className="data-table">
                  <thead><tr>
                    <th>Teacher</th>
                    <th>Subject</th>
                    <th>Class</th>
                    <th>Contact</th>
                    <th className="text-right">Actions</th>
                  </tr></thead>
                  <tbody>
                    {teachers.map(teacher => {
                      const klass = classFor(teacher)
                      return (
                        <tr
                          key={teacher.id}
                          className="cursor-pointer"
                          onClick={() => openDetail(teacher.id)}
                        >
                          <td>
                            <div className="flex min-w-[180px] items-center gap-3">
                              <PersonAvatar name={teacher.fullName} />
                              <div className="min-w-0">
                                <p className="truncate font-medium text-slate-800">{teacher.fullName}</p>
                                <p className="font-mono text-[11px] text-slate-400">{teacher.tscNo}</p>
                              </div>
                            </div>
                          </td>
                          <td><Badge variant="brand">{teacher.subject}</Badge></td>
                          <td>
                            {klass ? (
                              <div className="space-y-1">
                                <p className="text-slate-700">{klass.name}</p>
                                <Badge variant="gray">{formatGrade(klass.grade)}</Badge>
                              </div>
                            ) : (
                              <span className="italic text-slate-300">Unassigned</span>
                            )}
                          </td>
                          <td>
                            <div className="space-y-0.5 text-sm">
                              <p className="text-slate-600">{teacher.email ?? <span className="italic text-slate-300">—</span>}</p>
                              <p className="text-xs text-slate-400">{teacher.phone ?? '—'}</p>
                            </div>
                          </td>
                          <td className="text-right">{renderActions(teacher)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 md:hidden">
                {teachers.map(teacher => {
                  const klass = classFor(teacher)
                  return (
                    <div
                      key={teacher.id}
                      className="cursor-pointer rounded-xl border border-surface-200 p-4 transition-colors hover:border-brand-200 hover:bg-brand-50/20"
                      onClick={() => openDetail(teacher.id)}
                    >
                      <div className="flex items-start gap-3">
                        <PersonAvatar name={teacher.fullName} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-slate-800">{teacher.fullName}</p>
                          <p className="font-mono text-[11px] text-slate-400">{teacher.tscNo}</p>
                        </div>
                        {renderActions(teacher)}
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2 pl-[3.25rem]">
                        <Badge variant="brand">{teacher.subject}</Badge>
                        {klass ? (
                          <>
                            <Badge variant="gray">{klass.name}</Badge>
                            <Badge variant="gray">{formatGrade(klass.grade)}</Badge>
                          </>
                        ) : (
                          <Badge variant="gray">Unassigned class</Badge>
                        )}
                      </div>
                      <p className="mt-2 pl-[3.25rem] text-xs text-slate-500">
                        {teacher.email ?? '—'} {teacher.phone ? `· ${teacher.phone}` : ''}
                      </p>
                    </div>
                  )
                })}
              </div>
            </>
          )}

          {!loading && teachers.length > 0 && (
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
        title={editingId ? 'Edit Teacher' : 'Add Teacher'}
        size="lg"
        actions={[
          <Button key="c" variant="secondary" onClick={() => setShowModal(false)} disabled={saving}>Cancel</Button>,
          <Button key="s" type="submit" form="teacher-form" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Update Teacher' : 'Add Teacher'}</Button>,
        ]}
      >
        {modalError && <ErrorBanner>{modalError}</ErrorBanner>}
        <form id="teacher-form" onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="TSC Number"
              value={form.tscNo}
              onChange={event => setForm({ ...form, tscNo: event.target.value })}
              required
              placeholder="e.g. TSC-12345"
            />
            <Input
              label="Full Name"
              value={form.fullName}
              onChange={event => setForm({ ...form, fullName: event.target.value })}
              required
              placeholder="e.g. Mary Wanjiru"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Email"
              type="email"
              value={form.email}
              onChange={event => setForm({ ...form, email: event.target.value })}
              required
              placeholder="teacher@school.ac.ke"
            />
            <Input
              label="Phone"
              value={form.phone}
              onChange={event => setForm({ ...form, phone: event.target.value })}
              required
              placeholder="+254 7…"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Input
                label="Subject"
                value={form.subject}
                onChange={event => setForm({ ...form, subject: event.target.value })}
                required
                list="teacher-subject-options"
                placeholder="e.g. Mathematics"
              />
              <datalist id="teacher-subject-options">
                {subjects.map(subject => <option key={subject} value={subject} />)}
              </datalist>
            </div>
            <Select
              label="Class (optional)"
              value={form.classId}
              onChange={event => setForm({ ...form, classId: event.target.value })}
              options={allClassOptions}
              placeholder="Unassigned"
            />
          </div>
          {!editingId && (
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">
                Login Password<span className="ml-0.5 text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  className="input-field pr-10"
                  type={showPassword ? 'text' : 'password'}
                  value={form.password}
                  onChange={event => setForm({ ...form, password: event.target.value })}
                  required
                  minLength={10}
                  autoComplete="new-password"
                  placeholder="Set teacher login password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(current => !current)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-surface-100 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="text-xs text-slate-400">At least 10 characters. The teacher will use this to sign in.</p>
            </div>
          )}
        </form>
      </Modal>

      <DetailDrawer
        open={Boolean(detailId)}
        onClose={closeDetail}
        title={detailTeacher?.fullName ?? 'Teacher details'}
        subtitle={detailTeacher?.tscNo ? `TSC ${detailTeacher.tscNo}` : null}
        leading={detailTeacher ? <PersonAvatar name={detailTeacher.fullName} size="lg" /> : null}
        footer={(
          <>
            <Button variant="secondary" onClick={closeDetail}>Close</Button>
            {detailTeacher && (
              <Button onClick={() => { const teacher = detailTeacher; closeDetail(); openModal(teacher) }}>
                <Edit2 className="h-4 w-4" />Edit Teacher
              </Button>
            )}
          </>
        )}
      >
        {detailLoading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-brand-600" />Loading teacher details…
          </div>
        ) : detailError ? (
          <div className="space-y-3">
            <ErrorBanner onClose={() => setDetailError('')}>{detailError}</ErrorBanner>
            <Button variant="secondary" size="sm" onClick={() => openDetail(detailId)}>Try again</Button>
          </div>
        ) : detailTeacher ? (
          <>
            <div className="grid grid-cols-2 gap-4 rounded-xl border border-surface-200 bg-surface-50 p-4">
              <InfoField label="TSC Number"><span className="font-mono">{detailTeacher.tscNo}</span></InfoField>
              <InfoField label="Subject">{detailTeacher.subject}</InfoField>
              <InfoField label="Class">{detailClass?.name ?? 'Unassigned'}</InfoField>
              <InfoField label="Grade">{detailClass ? formatGrade(detailClass.grade) : '—'}</InfoField>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-700">Contact</h3>
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-surface-200 p-4 sm:grid-cols-2">
                <InfoField label="Email">{detailTeacher.email}</InfoField>
                <InfoField label="Phone">{detailTeacher.phone}</InfoField>
              </div>
            </div>

            {detailTeacher.user && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-700">Login Account</h3>
                <div className="grid grid-cols-1 gap-3 rounded-xl border border-surface-200 p-4 sm:grid-cols-2">
                  <InfoField label="Account Name">{detailTeacher.user.fullName}</InfoField>
                  <InfoField label="Role">{detailTeacher.user.role}</InfoField>
                </div>
              </div>
            )}
          </>
        ) : null}
      </DetailDrawer>

      <ConfirmModal
        isOpen={Boolean(deleteId)}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Teacher"
        message="This will permanently remove the teacher. This cannot be undone."
        confirmLabel="Delete"
      />
    </Layout>
  )
}
