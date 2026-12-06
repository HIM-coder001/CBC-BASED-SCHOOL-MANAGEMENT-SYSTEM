import { Fragment, useState, useEffect, useCallback } from 'react'
import Layout from '../components/Layout'
import { Card, Button, Input, Select, Modal, Alert, EmptyState, SkeletonTable, PageHeader, Badge, ConfirmModal } from '../components/ui'
import Pagination from '../components/Pagination'
import { studentAPI, classAPI, parentAPI } from '../api'
import { notifySuccess } from '../utils/toast'
import { Plus, Edit2, Trash2, Users, Search } from 'lucide-react'

const EMPTY_FORM = { admissionNo: '', fullName: '', gender: '', dob: '', classId: '', parentId: '' }
const PAGE_SIZE = 20

export default function Students() {
  const [students, setStudents] = useState([])
  const [classes, setClasses]   = useState([])
  const [parents, setParents]   = useState([])
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 })
  const [loading, setLoading]   = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [error, setError] = useState('')
  const [modalError, setModalError] = useState('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [gradeFilter, setGradeFilter] = useState('')
  const [page, setPage] = useState(1)
  const [form, setForm] = useState(EMPTY_FORM)
  const [selectedIds, setSelectedIds] = useState([])
  const [deleteIds, setDeleteIds] = useState([])
  const [deleting, setDeleting]   = useState(false)

  useEffect(() => { fetchClasses(); fetchParents() }, [])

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
      const params = { page, limit: PAGE_SIZE }
      if (debouncedSearch) params.search = debouncedSearch
      if (gradeFilter) params.grade = gradeFilter
      const { data } = await studentAPI.getAll(params)
      const response = data.data ?? {}
      const records = response.students ?? (Array.isArray(response) ? response : [])
      const total = Number(response.total ?? records.length)
      const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

      setStudents(records)
      setPagination({ total, totalPages })
      if (page > totalPages) setPage(totalPages)
    }
    catch { setError('Failed to load students.') }
    finally { setLoading(false) }
  }, [page, debouncedSearch, gradeFilter])

  useEffect(() => { fetchStudents() }, [fetchStudents])

  const fetchClasses = async () => {
    try { const { data } = await classAPI.getAll(); setClasses(data.data ?? []) } catch { setError('Failed to load classes.') }
  }
  const fetchParents = async () => {
    try { const { data } = await parentAPI.getAll(); setParents(data.data ?? []) } catch { setError('Failed to load parents.') }
  }

  const openModal = (s = null) => {
    setModalError('')
    if (s) {
      setEditingId(s.id)
      setForm({ admissionNo: s.admissionNo ?? '', fullName: s.fullName ?? '', gender: s.gender ?? '', dob: s.dob ? s.dob.split('T')[0] : '', classId: s.classId ?? '', parentId: s.parentId ?? '' })
    } else {
      setEditingId(null); setForm(EMPTY_FORM)
    }
    setShowModal(true)
  }

  const handleSubmit = async (e) => {
    e.preventDefault(); setModalError('')
    try {
      const payload = { ...form, classId: form.classId ? Number(form.classId) : undefined, parentId: form.parentId ? Number(form.parentId) : undefined, dob: form.dob ? new Date(form.dob) : undefined }
      if (editingId) await studentAPI.update(editingId, payload)
      else await studentAPI.create(payload)
      notifySuccess(editingId ? 'Student updated successfully.' : 'Student added successfully.')
      setShowModal(false)
      await fetchStudents()
    } catch (err) { setModalError(err.response?.data?.message ?? 'Failed to save student.') }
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
    }
    catch (err) {
      setError(err.response?.data?.message ?? 'Failed to delete student(s).')
      setDeleteIds([])
    }
    finally { setDeleting(false) }
  }

  const filtered = students
  const visibleIds = filtered.map(student => student.id)
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every(id => selectedIds.includes(id))
  const toggleVisibleStudents = () => {
    setSelectedIds(current => {
      const next = new Set(current)
      if (allVisibleSelected) visibleIds.forEach(id => next.delete(id))
      else visibleIds.forEach(id => next.add(id))
      return [...next]
    })
  }

  const classMap  = Object.fromEntries(classes.map(c => [c.id, c]))
  const parentMap = Object.fromEntries(parents.map(p => [p.id, p]))
  const gradeOptions = [...new Set(classes.map(item => String(item.grade ?? '').trim()).filter(Boolean))]
    .sort((gradeA, gradeB) => gradeA.localeCompare(gradeB, undefined, { numeric: true, sensitivity: 'base' }))
  const groupedStudents = filtered.reduce((groups, student) => {
    const grade = classMap[student.classId]?.grade ?? student.class?.grade
    const key = grade == null || String(grade).trim() === '' ? 'unassigned' : String(grade).trim()
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(student)
    return groups
  }, new Map())
  const sortedGroups = [...groupedStudents.entries()].sort(([gradeA], [gradeB]) => {
    if (gradeA === 'unassigned') return 1
    if (gradeB === 'unassigned') return -1
    return gradeA.localeCompare(gradeB, undefined, { numeric: true, sensitivity: 'base' })
  })

  return (
    <Layout>
      <div className="space-y-6">
        <PageHeader
          title="Students"
          subtitle={`${pagination.total} ${search.trim() || gradeFilter ? 'matching students' : 'enrolled'}`}
          actions={(
            <div className="flex items-center gap-2">
              {selectedIds.length > 0 && (
                <Button variant="danger" onClick={() => setDeleteIds([...selectedIds])}>
                  <Trash2 className="w-4 h-4" />Delete selected ({selectedIds.length})
                </Button>
              )}
              <Button onClick={() => openModal()}><Plus className="w-4 h-4" />Add Student</Button>
            </div>
          )}
        />

        {error && <Alert type="error" onClose={() => setError('')}>{error}</Alert>}

        <Card>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                className="input-field pl-9"
                placeholder="Search by name or admission no…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            <div className="w-full sm:max-w-xs">
              <Select
                label="Filter by grade"
                value={gradeFilter}
                onChange={event => {
                  setGradeFilter(event.target.value)
                  setPage(1)
                }}
                options={[
                  ...gradeOptions.map(grade => ({
                    value: grade,
                    label: /^grade\b/i.test(grade) ? grade : `Grade ${grade}`,
                  })),
                  { value: 'unassigned', label: 'Unassigned' },
                ]}
                placeholder="All grades"
              />
            </div>
          </div>

          {loading ? <SkeletonTable rows={6} cols={5} /> : filtered.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No students found"
              description={search.trim() || gradeFilter ? 'Try changing your search or grade filter.' : 'Add your first student to get started.'}
              action={!search.trim() && !gradeFilter && <Button onClick={() => openModal()}><Plus className="w-4 h-4" />Add Student</Button>}
            />
          ) : (
            <div className="table-wrapper">
              <table className="data-table">
                <thead><tr>
                  <th>
                    <input
                      type="checkbox"
                      aria-label="Select all students on this page"
                      checked={allVisibleSelected}
                      onChange={toggleVisibleStudents}
                    />
                  </th>
                  <th>Admission No.</th><th>Full Name</th><th>Gender</th><th>Class</th><th>Parent</th><th>Actions</th>
                </tr></thead>
                <tbody>
                  {sortedGroups.map(([grade, gradeStudents]) => (
                    <Fragment key={`grade-${grade}`}>
                      <tr className="bg-surface-50">
                        <td colSpan={7} className="font-semibold text-slate-700">
                          {grade === 'unassigned' ? 'Unassigned grade' : /^grade\b/i.test(grade) ? grade : `Grade ${grade}`}
                          <span className="ml-2 text-xs font-normal text-slate-500">{gradeStudents.length} students on this page</span>
                        </td>
                      </tr>
                      {gradeStudents.map(s => (
                        <tr key={s.id}>
                          <td>
                            <input
                              type="checkbox"
                              aria-label={`Select ${s.fullName}`}
                              checked={selectedIds.includes(s.id)}
                              onChange={() => setSelectedIds(current => (
                                current.includes(s.id)
                                  ? current.filter(id => id !== s.id)
                                  : [...current, s.id]
                              ))}
                            />
                          </td>
                          <td><span className="font-mono text-xs bg-surface-100 px-2 py-0.5 rounded">{s.admissionNo}</span></td>
                          <td className="font-medium text-slate-800">{s.fullName}</td>
                          <td><Badge variant={s.gender === 'MALE' ? 'info' : 'purple'}>{s.gender}</Badge></td>
                          <td className="text-slate-500">{classMap[s.classId]?.name ?? s.class?.name ?? <span className="text-slate-300 italic">Unassigned</span>}</td>
                          <td className="text-slate-500">{parentMap[s.parentId]?.fullName ?? <span className="text-slate-300 italic">None</span>}</td>
                          <td>
                            <div className="flex items-center gap-1.5">
                              <button onClick={() => openModal(s)} className="p-1.5 rounded-lg text-slate-400 hover:text-brand-600 hover:bg-brand-50 transition-colors"><Edit2 className="w-4 h-4" /></button>
                              <button onClick={() => setDeleteIds([s.id])} className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"><Trash2 className="w-4 h-4" /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!loading && filtered.length > 0 && (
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

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editingId ? 'Edit Student' : 'Add Student'}
        actions={[
          <Button key="c" variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button>,
          <Button key="s" onClick={handleSubmit}>{editingId ? 'Update' : 'Create'}</Button>,
        ]}>
        {modalError && <Alert type="error" className="mb-4">{modalError}</Alert>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input label="Admission Number" value={form.admissionNo} onChange={e => setForm({...form, admissionNo: e.target.value})} required placeholder="e.g. ADM-2024-001" />
          <Input label="Full Name" value={form.fullName} onChange={e => setForm({...form, fullName: e.target.value})} required placeholder="e.g. Jane Wanjiku" />
          <div className="grid grid-cols-2 gap-4">
            <Select label="Gender" value={form.gender} onChange={e => setForm({...form, gender: e.target.value})} required options={[{value:'MALE',label:'Male'},{value:'FEMALE',label:'Female'}]} />
            <Input label="Date of Birth" type="date" value={form.dob} onChange={e => setForm({...form, dob: e.target.value})} required />
          </div>
          <Select label="Class (optional)" value={form.classId} onChange={e => setForm({...form, classId: e.target.value})} options={classes.map(c => ({value: c.id, label: `${c.name} — Grade ${c.grade}`}))} />
          <Select label="Parent / Guardian (optional)" value={form.parentId} onChange={e => setForm({...form, parentId: e.target.value})}
            options={parents.map(p => ({value: p.id, label: `${p.fullName} — ${p.email}`}))}
            placeholder="Select parent…" />
        </form>
      </Modal>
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
