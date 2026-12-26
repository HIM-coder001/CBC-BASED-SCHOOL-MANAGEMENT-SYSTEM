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
  SearchSelect,
  SelectionBar,
  formatClassLabel,
  formatGrade,
  gradeKey,
} from '../components/directory'
import { studentAPI, classAPI, fetchAllParents, apiErrorMessage } from '../api'
import { notifySuccess } from '../utils/toast'
import { gradeRank } from '../utils/cbc'
import { Plus, Edit2, Trash2, Users, Upload, Eye, Loader2 } from 'lucide-react'

const EMPTY_FORM = { admissionNo: '', fullName: '', gender: '', dob: '', classId: '', parentId: '' }
const PAGE_SIZE = 20
const ICON_ACTION = 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors'

const formatDob = (value) => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10)
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })
}

export default function Students() {
  const [students, setStudents] = useState([])
  const [classes, setClasses] = useState([])
  const [parents, setParents] = useState([])
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 })
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [modalError, setModalError] = useState('')
  const [capError, setCapError] = useState(null)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [gradeFilter, setGradeFilter] = useState('')
  const [classFilter, setClassFilter] = useState('')
  const [page, setPage] = useState(1)
  const [form, setForm] = useState(EMPTY_FORM)
  const [selectedIds, setSelectedIds] = useState([])
  const [deleteIds, setDeleteIds] = useState([])
  const [deleting, setDeleting] = useState(false)
  const [detailId, setDetailId] = useState(null)
  const [detailStudent, setDetailStudent] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const detailRequestRef = useRef(0)

  useEffect(() => {
    const loadSupport = async () => {
      try {
        const { data } = await classAPI.getAll()
        setClasses(data.data ?? [])
      } catch (err) {
        setError(apiErrorMessage(err, 'Failed to load classes.'))
      }
    }
    const loadParents = async () => {
      try {
        setParents(await fetchAllParents())
      } catch (err) {
        setError(apiErrorMessage(err, 'Failed to load parents.'))
      }
    }
    loadSupport()
    loadParents()
  }, [])

  useEffect(() => {
    const timeout = setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timeout)
  }, [search])

  const fetchStudents = useCallback(async () => {
    try {
      setLoading(true)
      setError('')
      const params = { page, limit: PAGE_SIZE }
      if (debouncedSearch) params.search = debouncedSearch
      if (gradeFilter) params.grade = gradeFilter
      if (classFilter) params.classId = classFilter
      const { data } = await studentAPI.getAll(params)
      const response = data.data ?? {}
      const records = response.students ?? (Array.isArray(response) ? response : [])
      const total = Number(response.total ?? records.length)
      const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

      setStudents(records)
      setPagination({ total, totalPages })
      if (page > totalPages) setPage(totalPages)
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to load students.'))
    } finally {
      setLoading(false)
    }
  }, [page, debouncedSearch, gradeFilter, classFilter])

  useEffect(() => { fetchStudents() }, [fetchStudents])

  useEffect(() => {
    setSelectedIds([])
  }, [debouncedSearch, gradeFilter, classFilter])

  const classMap = useMemo(
    () => Object.fromEntries(classes.map(item => [item.id, item])),
    [classes]
  )
  const parentMap = useMemo(
    () => Object.fromEntries(parents.map(item => [item.id, item])),
    [parents]
  )

  const gradeOptions = useMemo(() => {
    const byKey = new Map()
    for (const klass of classes) {
      const raw = String(klass.grade ?? '').trim()
      if (!raw) continue
      const key = gradeKey(raw)
      if (!byKey.has(key)) byKey.set(key, raw)
    }
    return [...byKey.entries()]
      .sort(([a], [b]) => gradeRank(a) - gradeRank(b) || a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
      .map(([, raw]) => ({ value: raw, label: formatGrade(raw) }))
  }, [classes])

  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => {
      const gradeCompare = gradeRank(a.grade) - gradeRank(b.grade)
        || gradeKey(a.grade).localeCompare(gradeKey(b.grade), undefined, { numeric: true, sensitivity: 'base' })
      return gradeCompare || String(a.name ?? '').localeCompare(String(b.name ?? ''))
    }),
    [classes]
  )

  const filteredClasses = useMemo(
    () => sortedClasses.filter(klass => !gradeFilter || gradeKey(klass.grade) === gradeKey(gradeFilter)),
    [sortedClasses, gradeFilter]
  )

  const classOptions = useMemo(
    () => filteredClasses.map(klass => ({ value: String(klass.id), label: formatClassLabel(klass) })),
    [filteredClasses]
  )
  const allClassOptions = useMemo(
    () => sortedClasses.map(klass => ({ value: String(klass.id), label: formatClassLabel(klass) })),
    [sortedClasses]
  )

  const parentOptions = useMemo(
    () => parents.map(parent => ({
      value: String(parent.id),
      label: parent.fullName ?? parent.user?.fullName ?? 'Unnamed parent',
      sublabel: [parent.phone ?? parent.user?.phone, parent.email ?? parent.user?.email].filter(Boolean).join(' · '),
    })),
    [parents]
  )

  const hasFilters = Boolean(debouncedSearch || gradeFilter || classFilter)

  const handleGradeChange = (value) => {
    setGradeFilter(value)
    setPage(1)
    if (classFilter) {
      const current = classes.find(klass => String(klass.id) === String(classFilter))
      if (value && (!current || gradeKey(current.grade) !== gradeKey(value))) setClassFilter('')
    }
  }

  const clearFilters = () => {
    setSearch('')
    setDebouncedSearch('')
    setGradeFilter('')
    setClassFilter('')
    setPage(1)
  }

  const activeFilters = [
    ...(debouncedSearch ? [{ key: 'search', label: `Search: "${debouncedSearch}"`, onRemove: () => setSearch('') }] : []),
    ...(gradeFilter ? [{ key: 'grade', label: `Grade: ${formatGrade(gradeFilter)}`, onRemove: () => { setGradeFilter(''); setPage(1) } }] : []),
    ...(classFilter ? [{
      key: 'class',
      label: `Class: ${classMap[classFilter]?.name ?? 'Selected class'}`,
      onRemove: () => { setClassFilter(''); setPage(1) },
    }] : []),
  ]

  const classFor = (student) => classMap[student.classId] ?? student.class ?? null
  const parentFor = (student) => parentMap[student.parentId] ?? student.parent ?? null

  const openModal = (student = null) => {
    setModalError('')
    setCapError(null)
    if (student) {
      setEditingId(student.id)
      setForm({
        admissionNo: student.admissionNo ?? '',
        fullName: student.fullName ?? '',
        gender: student.gender ?? '',
        dob: student.dob ? String(student.dob).split('T')[0] : '',
        classId: student.classId ? String(student.classId) : '',
        parentId: student.parentId ? String(student.parentId) : '',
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
    setCapError(null)
    setSaving(true)
    try {
      const payload = {
        ...form,
        classId: form.classId ? Number(form.classId) : undefined,
        parentId: form.parentId ? Number(form.parentId) : undefined,
        dob: form.dob ? new Date(form.dob) : undefined,
      }
      if (editingId) await studentAPI.update(editingId, payload)
      else await studentAPI.create(payload)
      notifySuccess(editingId ? 'Student updated successfully.' : 'Student added successfully.')
      setShowModal(false)
      await fetchStudents()
    } catch (err) {
      const data = err.response?.data
      setModalError(data?.message ?? apiErrorMessage(err, 'Failed to save student.'))
      if (data?.code === 'STUDENT_CAP_REACHED') setCapError(data)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      if (deleteIds.length > 1) await studentAPI.deleteMany(deleteIds)
      else await studentAPI.delete(deleteIds[0])
      notifySuccess(deleteIds.length > 1
        ? `${deleteIds.length} students deleted successfully.`
        : 'Student deleted successfully.')
      setSelectedIds(current => current.filter(id => !deleteIds.includes(id)))
      setDeleteIds([])
      await fetchStudents()
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to delete student(s).'))
      setDeleteIds([])
    } finally {
      setDeleting(false)
    }
  }

  const openDetail = async (id) => {
    const requestId = ++detailRequestRef.current
    setDetailId(id)
    setDetailStudent(null)
    setDetailError('')
    setDetailLoading(true)
    try {
      const { data } = await studentAPI.getById(id)
      if (detailRequestRef.current !== requestId) return
      setDetailStudent(data.data ?? null)
    } catch (err) {
      if (detailRequestRef.current !== requestId) return
      setDetailError(apiErrorMessage(err, 'Failed to load student details.'))
    } finally {
      if (detailRequestRef.current === requestId) setDetailLoading(false)
    }
  }

  const closeDetail = () => {
    detailRequestRef.current += 1
    setDetailId(null)
    setDetailStudent(null)
    setDetailError('')
    setDetailLoading(false)
  }

  const visibleIds = students.map(student => student.id)
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every(id => selectedIds.includes(id))
  const toggleVisibleStudents = () => {
    setSelectedIds(current => {
      const next = new Set(current)
      if (allVisibleSelected) visibleIds.forEach(id => next.delete(id))
      else visibleIds.forEach(id => next.add(id))
      return [...next]
    })
  }
  const toggleStudent = (id) => {
    setSelectedIds(current => (
      current.includes(id)
        ? current.filter(item => item !== id)
        : [...current, id]
    ))
  }

  const renderActions = (student) => (
    <div className="flex items-center gap-1" onClick={event => event.stopPropagation()}>
      <button
        type="button"
        onClick={() => openDetail(student.id)}
        aria-label={`View ${student.fullName}`}
        title="View details"
        className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
      >
        <Eye className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => openModal(student)}
        aria-label={`Edit ${student.fullName}`}
        title="Edit student"
        className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
      >
        <Edit2 className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => setDeleteIds([student.id])}
        aria-label={`Delete ${student.fullName}`}
        title="Delete student"
        className={`${ICON_ACTION} hover:bg-red-50 hover:text-red-600`}
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  )

  const detailClass = detailStudent ? classFor(detailStudent) : null
  const detailParent = detailStudent ? parentFor(detailStudent) : null

  return (
    <Layout>
      <div className="space-y-6">
        <PageHeader
          title="Students"
          subtitle={`${pagination.total} ${hasFilters ? 'matching student' : 'enrolled student'}${pagination.total === 1 ? '' : 's'}`}
          actions={(
            <div className="flex items-center gap-2 flex-wrap">
              <Link to="/import" className="btn-secondary">
                <Upload className="h-4 w-4" />Import Students
              </Link>
              <Button onClick={() => openModal()}><Plus className="h-4 w-4" />Add Student</Button>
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
                placeholder="Search by name or admission no…"
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:items-end">
                <div className="sm:w-44">
                  <Select
                    label="Grade"
                    value={gradeFilter}
                    placeholder="All grades"
                    options={gradeOptions}
                    onChange={event => handleGradeChange(event.target.value)}
                  />
                </div>
                <div className="sm:w-56">
                  <Select
                    label="Class"
                    value={classFilter}
                    placeholder="All classes"
                    options={classOptions}
                    onChange={event => { setClassFilter(event.target.value); setPage(1) }}
                    disabled={filteredClasses.length === 0}
                  />
                </div>
              </div>
            </div>
            <ActiveFilters filters={activeFilters} onClearAll={hasFilters ? clearFilters : undefined} />
            <SelectionBar
              count={selectedIds.length}
              onClear={() => setSelectedIds([])}
              onDelete={() => setDeleteIds([...selectedIds])}
              deleting={deleting}
            />
          </div>

          {loading ? <SkeletonTable rows={6} cols={6} /> : students.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No students found"
              description={hasFilters ? 'Try changing or clearing your filters.' : 'Add your first student to get started.'}
              action={hasFilters
                ? <Button variant="secondary" onClick={clearFilters}>Clear filters</Button>
                : <Button onClick={() => openModal()}><Plus className="h-4 w-4" />Add Student</Button>}
            />
          ) : (
            <>
              <div className="table-wrapper hidden md:block">
                <table className="data-table">
                  <thead><tr>
                    <th className="w-10">
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border-surface-300 text-brand-600 focus:ring-brand-500"
                        aria-label="Select all students on this page"
                        checked={allVisibleSelected}
                        onChange={toggleVisibleStudents}
                      />
                    </th>
                    <th>Student</th>
                    <th>Class</th>
                    <th>Gender</th>
                    <th>Parent / Guardian</th>
                    <th className="text-right">Actions</th>
                  </tr></thead>
                  <tbody>
                    {students.map(student => {
                      const klass = classFor(student)
                      const parent = parentFor(student)
                      return (
                        <tr
                          key={student.id}
                          className="cursor-pointer"
                          onClick={() => openDetail(student.id)}
                        >
                          <td onClick={event => event.stopPropagation()}>
                            <input
                              type="checkbox"
                              className="h-4 w-4 rounded border-surface-300 text-brand-600 focus:ring-brand-500"
                              aria-label={`Select ${student.fullName}`}
                              checked={selectedIds.includes(student.id)}
                              onChange={() => toggleStudent(student.id)}
                            />
                          </td>
                          <td>
                            <div className="flex min-w-[180px] items-center gap-3">
                              <PersonAvatar name={student.fullName} />
                              <div className="min-w-0">
                                <p className="truncate font-medium text-slate-800">{student.fullName}</p>
                                <p className="font-mono text-[11px] text-slate-400">{student.admissionNo}</p>
                              </div>
                            </div>
                          </td>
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
                            <Badge variant={student.gender === 'MALE' ? 'info' : 'purple'}>{student.gender}</Badge>
                          </td>
                          <td className="text-slate-500">
                            {parent?.fullName ?? <span className="italic text-slate-300">None</span>}
                          </td>
                          <td className="text-right">{renderActions(student)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 md:hidden">
                {students.map(student => {
                  const klass = classFor(student)
                  const parent = parentFor(student)
                  return (
                    <div
                      key={student.id}
                      className="cursor-pointer rounded-xl border border-surface-200 p-4 transition-colors hover:border-brand-200 hover:bg-brand-50/20"
                      onClick={() => openDetail(student.id)}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          className="mt-1 h-4 w-4 rounded border-surface-300 text-brand-600 focus:ring-brand-500"
                          aria-label={`Select ${student.fullName}`}
                          checked={selectedIds.includes(student.id)}
                          onClick={event => event.stopPropagation()}
                          onChange={() => toggleStudent(student.id)}
                        />
                        <PersonAvatar name={student.fullName} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-slate-800">{student.fullName}</p>
                          <p className="font-mono text-[11px] text-slate-400">{student.admissionNo}</p>
                        </div>
                        {renderActions(student)}
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2 pl-7">
                        {klass ? (
                          <>
                            <Badge variant="brand">{klass.name}</Badge>
                            <Badge variant="gray">{formatGrade(klass.grade)}</Badge>
                          </>
                        ) : (
                          <Badge variant="gray">Unassigned class</Badge>
                        )}
                        <Badge variant={student.gender === 'MALE' ? 'info' : 'purple'}>{student.gender}</Badge>
                      </div>
                      <p className="mt-2 pl-7 text-xs text-slate-500">
                        Parent / Guardian: {parent?.fullName ?? <span className="italic text-slate-300">None</span>}
                      </p>
                    </div>
                  )
                })}
              </div>
            </>
          )}

          {!loading && students.length > 0 && (
            <Pagination
              totalItems={pagination.total}
              currentPage={page}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
              summary={selectedIds.length > 0 ? `${selectedIds.length} selected` : ''}
            />
          )}
        </Card>
      </div>

      <Modal
        isOpen={showModal}
        onClose={() => !saving && setShowModal(false)}
        title={editingId ? 'Edit Student' : 'Add Student'}
        size="lg"
        actions={[
          <Button key="c" variant="secondary" onClick={() => setShowModal(false)} disabled={saving}>Cancel</Button>,
          <Button key="s" type="submit" form="student-form" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Update Student' : 'Add Student'}</Button>,
        ]}
      >
        {modalError && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <p>{modalError}</p>
            {capError && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-red-600">
                <span>{capError.data?.studentCount ?? 0} of {capError.data?.studentCap ?? 0} learners used on {capError.data?.planName} plan.</span>
                <Link to="/billing" className="font-semibold underline" onClick={() => setShowModal(false)}>Upgrade plan</Link>
              </div>
            )}
          </div>
        )}
        <form id="student-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Admission Number"
              value={form.admissionNo}
              onChange={event => setForm({ ...form, admissionNo: event.target.value })}
              required
              placeholder="e.g. ADM-2024-001"
              hint="Must be unique within your school."
            />
            <Input
              label="Full Name"
              value={form.fullName}
              onChange={event => setForm({ ...form, fullName: event.target.value })}
              required
              placeholder="e.g. Jane Wanjiku"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Gender"
              value={form.gender}
              onChange={event => setForm({ ...form, gender: event.target.value })}
              required
              placeholder="Select gender…"
              options={[{ value: 'MALE', label: 'Male' }, { value: 'FEMALE', label: 'Female' }]}
            />
            <Input
              label="Date of Birth"
              type="date"
              value={form.dob}
              onChange={event => setForm({ ...form, dob: event.target.value })}
              required
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Class (optional)"
              value={form.classId}
              onChange={event => setForm({ ...form, classId: event.target.value })}
              options={allClassOptions}
              placeholder="Unassigned"
            />
            <SearchSelect
              label="Parent / Guardian (optional)"
              value={form.parentId}
              onChange={value => setForm({ ...form, parentId: value })}
              options={parentOptions}
              placeholder="Search by name, phone, or email…"
            />
          </div>
        </form>
      </Modal>

      <DetailDrawer
        open={Boolean(detailId)}
        onClose={closeDetail}
        title={detailStudent?.fullName ?? 'Student details'}
        subtitle={detailStudent?.admissionNo ? `Admission ${detailStudent.admissionNo}` : null}
        leading={detailStudent ? <PersonAvatar name={detailStudent.fullName} size="lg" /> : null}
        footer={(
          <>
            <Button variant="secondary" onClick={closeDetail}>Close</Button>
            {detailStudent && (
              <Button onClick={() => { const student = detailStudent; closeDetail(); openModal(student) }}>
                <Edit2 className="h-4 w-4" />Edit Student
              </Button>
            )}
          </>
        )}
      >
        {detailLoading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-brand-600" />Loading student details…
          </div>
        ) : detailError ? (
          <div className="space-y-3">
            <ErrorBanner onClose={() => setDetailError('')}>{detailError}</ErrorBanner>
            <Button variant="secondary" size="sm" onClick={() => openDetail(detailId)}>Try again</Button>
          </div>
        ) : detailStudent ? (
          <>
            <div className="grid grid-cols-2 gap-4 rounded-xl border border-surface-200 bg-surface-50 p-4">
              <InfoField label="Admission No">
                <span className="font-mono">{detailStudent.admissionNo}</span>
              </InfoField>
              <InfoField label="Date of Birth">{formatDob(detailStudent.dob)}</InfoField>
              <InfoField label="Class">{detailClass?.name ?? 'Unassigned'}</InfoField>
              <InfoField label="Grade">{detailClass ? formatGrade(detailClass.grade) : '—'}</InfoField>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-700">Parent / Guardian</h3>
              {detailParent ? (
                <div className="space-y-3 rounded-xl border border-surface-200 p-4">
                  <InfoField label="Name">{detailParent.fullName}</InfoField>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <InfoField label="Phone">{detailParent.phone}</InfoField>
                    <InfoField label="Email">{detailParent.email}</InfoField>
                  </div>
                  {detailParent.occupation && (
                    <InfoField label="Occupation">{detailParent.occupation}</InfoField>
                  )}
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-surface-300 px-4 py-5 text-sm text-slate-400">
                  No parent or guardian is linked to this student.
                </p>
              )}
            </div>
          </>
        ) : null}
      </DetailDrawer>

      <ConfirmModal
        isOpen={deleteIds.length > 0}
        onClose={() => setDeleteIds([])}
        onConfirm={handleDelete}
        loading={deleting}
        title={deleteIds.length > 1 ? `Delete ${deleteIds.length} Students` : 'Delete Student'}
        message={deleteIds.length > 1
          ? `This will permanently delete ${deleteIds.length} students and all their records. This cannot be undone.`
          : 'This will permanently delete the student and all their records. This cannot be undone.'}
        confirmLabel={deleteIds.length > 1 ? `Delete ${deleteIds.length} Students` : 'Delete'}
      />
    </Layout>
  )
}
