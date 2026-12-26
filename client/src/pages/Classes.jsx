import { useCallback, useEffect, useMemo, useState } from 'react'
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
  formatGrade,
} from '../components/directory'
import { classAPI, apiErrorMessage } from '../api'
import { notifySuccess, notifyError } from '../utils/toast'
import {
  CBC_FORM_GRADES,
  SENIOR_PATHWAYS,
  gradeBand,
  gradeKey,
  gradeRank,
  isSeniorGrade,
  normalizePathway,
  pathwayLabel,
} from '../utils/cbc'
import { Plus, Edit2, Trash2, School, Eye, Users, GraduationCap } from 'lucide-react'

const EMPTY = { name: '', grade: '', stream: '', pathway: '' }
const PAGE_SIZE = 12
const ICON_ACTION = 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors'

export default function Classes() {
  const [classes, setClasses] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [gradeFilter, setGradeFilter] = useState('')
  const [page, setPage] = useState(1)
  const [showModal, setShowModal] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [modalError, setModalError] = useState('')
  const [form, setForm] = useState(EMPTY)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [detailClass, setDetailClass] = useState(null)

  const fetchClasses = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const allClasses = []
      let pageNumber = 1
      let pageRecords
      do {
        const { data } = await classAPI.getAll({ page: pageNumber, limit: 200 })
        pageRecords = Array.isArray(data.data) ? data.data : []
        allClasses.push(...pageRecords)
        pageNumber += 1
      } while (pageRecords.length === 200 && pageNumber <= 50)
      setClasses(allClasses)
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to load classes.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchClasses() }, [fetchClasses])

  const gradeOptions = useMemo(() => {
    const unique = [...new Set(classes.map(c => String(c.grade ?? '').trim()).filter(Boolean))]
    unique.sort((a, b) => gradeRank(a) - gradeRank(b) || a.localeCompare(b, undefined, { numeric: true }))
    return unique.map(grade => ({ value: grade, label: formatGrade(grade) }))
  }, [classes])

  const gradeFormOptions = useMemo(() => {
    const current = String(form.grade ?? '').trim()
    const values = [...CBC_FORM_GRADES]
    if (current && !values.includes(current)) {
      const currentKey = gradeKey(current)
      return [current, ...values.filter(value => gradeKey(value) !== currentKey)]
        .map(value => ({ value, label: formatGrade(value) }))
    }
    return values.map(value => ({ value, label: formatGrade(value) }))
  }, [form.grade])

  const formBand = gradeBand(form.grade)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return classes.filter(cls => {
      if (gradeFilter && String(cls.grade ?? '').trim() !== gradeFilter) return false
      if (!q) return true
      const haystack = [
        cls.name,
        cls.grade,
        formatGrade(cls.grade),
        cls.stream,
        pathwayLabel(cls.pathway),
        ...(cls.teachers ?? []).map(t => t.fullName),
      ].filter(Boolean).join(' ').toLowerCase()
      return haystack.includes(q)
    })
  }, [classes, search, gradeFilter])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))

  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  const visibleClasses = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const totalStudents = useMemo(
    () => classes.reduce((sum, cls) => sum + (cls.students?.length ?? 0), 0),
    [classes]
  )
  const hasFilters = Boolean(search.trim() || gradeFilter)

  const activeFilters = []
  if (search.trim()) {
    activeFilters.push({
      key: 'search',
      label: `Search: "${search.trim()}"`,
      onRemove: () => { setSearch(''); setPage(1) },
    })
  }
  if (gradeFilter) {
    activeFilters.push({
      key: 'grade',
      label: formatGrade(gradeFilter),
      onRemove: () => { setGradeFilter(''); setPage(1) },
    })
  }

  const clearFilters = () => {
    setSearch('')
    setGradeFilter('')
    setPage(1)
  }

  const openModal = (cls = null) => {
    setModalError('')
    if (cls) {
      setEditingId(cls.id)
      setForm({
        name: cls.name ?? '',
        grade: cls.grade ?? '',
        stream: cls.stream ?? '',
        pathway: normalizePathway(cls.pathway) ?? '',
      })
    } else {
      setEditingId(null)
      setForm(EMPTY)
    }
    setShowModal(true)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setModalError('')
    const payload = {
      name: form.name.trim(),
      grade: form.grade.trim(),
      stream: form.stream.trim(),
      pathway: isSeniorGrade(form.grade) ? (normalizePathway(form.pathway) ?? null) : null,
    }
    if (!payload.name || !payload.grade) {
      setModalError('Class name and grade are required.')
      return
    }
    setSaving(true)
    try {
      if (editingId) await classAPI.update(editingId, payload)
      else await classAPI.create(payload)
      await fetchClasses()
      setShowModal(false)
      notifySuccess(editingId ? 'Class updated successfully.' : 'Class created successfully.')
    } catch (err) {
      setModalError(apiErrorMessage(err, 'Failed to save class.'))
    } finally {
      setSaving(false)
    }
  }

  const requestDelete = (cls) => {
    const count = cls.students?.length ?? 0
    if (count > 0) {
      notifyError(`Move or reassign ${count} enrolled ${count === 1 ? 'student' : 'students'} before deleting ${cls.name}.`)
      return
    }
    setDeleteTarget(cls)
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await classAPI.delete(deleteTarget.id)
      setDeleteTarget(null)
      if (detailClass?.id === deleteTarget.id) setDetailClass(null)
      notifySuccess('Class deleted successfully.')
      await fetchClasses()
    } catch (err) {
      setDeleteTarget(null)
      notifyError(apiErrorMessage(err, 'Failed to delete class.'))
    } finally {
      setDeleting(false)
    }
  }

  const renderActions = (cls) => {
    const count = cls.students?.length ?? 0
    return (
      <div className="flex items-center justify-end gap-1" onClick={event => event.stopPropagation()}>
        <button
          type="button"
          onClick={() => setDetailClass(cls)}
          className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
          aria-label={`View ${cls.name}`}
          title="View class"
        >
          <Eye className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => openModal(cls)}
          className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
          aria-label={`Edit ${cls.name}`}
          title="Edit class"
        >
          <Edit2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => requestDelete(cls)}
          className={`${ICON_ACTION} ${count > 0 ? 'cursor-not-allowed opacity-40' : 'hover:bg-red-50 hover:text-red-600'}`}
          aria-label={count > 0 ? `Cannot delete ${cls.name}: ${count} enrolled students` : `Delete ${cls.name}`}
          title={count > 0 ? 'Move enrolled students out before deleting' : 'Delete class'}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    )
  }

  return (
    <Layout>
      <div className="space-y-6">
        <PageHeader
          title="Classes"
          subtitle={`${classes.length} ${classes.length === 1 ? 'class' : 'classes'} · ${totalStudents} ${totalStudents === 1 ? 'learner' : 'learners'} enrolled`}
          actions={<Button onClick={() => openModal()}><Plus className="h-4 w-4" />Add Class</Button>}
        />

        <ErrorBanner onClose={() => setError('')}>{error}</ErrorBanner>

        <Card>
          <div className="mb-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <DirectorySearch
                value={search}
                onChange={value => { setSearch(value); setPage(1) }}
                placeholder="Search classes, streams or teachers…"
              />
              <div className="sm:w-48">
                <Select
                  aria-label="Filter by grade"
                  value={gradeFilter}
                  placeholder="All grades"
                  onChange={event => { setGradeFilter(event.target.value); setPage(1) }}
                  options={gradeOptions}
                />
              </div>
            </div>
            <ActiveFilters filters={activeFilters} onClearAll={hasFilters ? clearFilters : undefined} />
          </div>

          {loading ? (
            <SkeletonTable rows={5} cols={5} />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={School}
              title={hasFilters ? 'No classes match your filters' : 'No classes yet'}
              description={hasFilters
                ? 'Try a different search term or clear your filters.'
                : 'Create your first class to start enrolling learners.'}
              action={hasFilters
                ? <Button variant="secondary" onClick={clearFilters}>Clear filters</Button>
                : <Button onClick={() => openModal()}><Plus className="h-4 w-4" />Add Class</Button>}
            />
          ) : (
            <>
              <div className="table-wrapper hidden md:block">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Class</th>
                      <th>Grade / Pathway</th>
                      <th>Stream</th>
                      <th>Learners</th>
                      <th>Class Teacher(s)</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleClasses.map(cls => {
                      const teachers = cls.teachers ?? []
                      const learners = cls.students ?? []
                      return (
                        <tr key={cls.id} className="cursor-pointer" onClick={() => setDetailClass(cls)}>
                          <td>
                            <div className="flex min-w-[170px] items-center gap-3">
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                                <School className="h-4 w-4" />
                              </span>
                              <div className="min-w-0">
                                <p className="truncate font-medium text-slate-800">{cls.name}</p>
                                <p className="truncate text-xs text-slate-400">
                                  {cls.stream ? `Stream ${cls.stream}` : 'No stream'}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant="brand">{formatGrade(cls.grade)}</Badge>
                              {cls.pathway && <Badge variant="purple">{pathwayLabel(cls.pathway)}</Badge>}
                            </div>
                          </td>
                          <td className="text-slate-500">{cls.stream || <span className="italic text-slate-300">—</span>}</td>
                          <td>
                            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700">
                              <Users className="h-3.5 w-3.5 text-slate-400" />
                              {learners.length} {learners.length === 1 ? 'learner' : 'learners'}
                            </span>
                          </td>
                          <td>
                            {teachers.length === 0 ? (
                              <span className="text-xs italic text-slate-400">Unassigned</span>
                            ) : (
                              <div className="flex items-center gap-2">
                                <PersonAvatar name={teachers[0].fullName} size="sm" />
                                <div className="min-w-0">
                                  <p className="truncate text-sm text-slate-700">{teachers[0].fullName}</p>
                                  {teachers.length > 1 && (
                                    <p className="text-xs text-slate-400">+{teachers.length - 1} more</p>
                                  )}
                                </div>
                              </div>
                            )}
                          </td>
                          <td className="text-right">{renderActions(cls)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 md:hidden">
                {visibleClasses.map(cls => {
                  const teachers = cls.teachers ?? []
                  const learnerCount = cls.students?.length ?? 0
                  return (
                    <div
                      key={cls.id}
                      className="cursor-pointer rounded-xl border border-surface-200 p-4 transition-colors hover:border-brand-200 hover:bg-brand-50/20"
                      onClick={() => setDetailClass(cls)}
                    >
                      <div className="flex items-start gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                          <School className="h-5 w-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-slate-800">{cls.name}</p>
                          <p className="truncate text-xs text-slate-500">
                            {formatGrade(cls.grade)}{cls.pathway ? ` · ${pathwayLabel(cls.pathway)}` : ''}{cls.stream ? ` · Stream ${cls.stream}` : ''}
                          </p>
                        </div>
                        {renderActions(cls)}
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2 pl-[3.25rem]">
                        {cls.pathway && <Badge variant="purple">{pathwayLabel(cls.pathway)}</Badge>}
                        <Badge variant="gray">
                          <Users className="mr-1 h-3 w-3" />
                          {learnerCount} {learnerCount === 1 ? 'learner' : 'learners'}
                        </Badge>
                        {teachers.length === 0 ? (
                          <span className="text-xs italic text-slate-400">No teacher assigned</span>
                        ) : (
                          <span className="truncate text-xs text-slate-500">
                            {teachers.map(t => t.fullName).join(', ')}
                          </span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>

              <Pagination
                totalItems={filtered.length}
                currentPage={page}
                pageSize={PAGE_SIZE}
                onPageChange={setPage}
                summary={`${classes.length} total`}
              />
            </>
          )}
        </Card>
      </div>

      <DetailDrawer
        open={Boolean(detailClass)}
        onClose={() => setDetailClass(null)}
        title={detailClass?.name ?? ''}
        subtitle={detailClass ? `${formatGrade(detailClass.grade)}${detailClass.pathway ? ` · ${pathwayLabel(detailClass.pathway)}` : ''}${detailClass.stream ? ` · Stream ${detailClass.stream}` : ''}` : ''}
        leading={(
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <GraduationCap className="h-5 w-5" />
          </span>
        )}
        footer={detailClass && (
          <>
            <Button variant="secondary" onClick={() => setDetailClass(null)}>Close</Button>
            <Button onClick={() => { const cls = detailClass; setDetailClass(null); openModal(cls) }}>
              <Edit2 className="h-4 w-4" />Edit Class
            </Button>
          </>
        )}
      >
        {detailClass && (
          <>
            <div className="grid grid-cols-2 gap-4">
              <InfoField label="Grade">{formatGrade(detailClass.grade)}</InfoField>
              <InfoField label="Stream">{detailClass.stream || null}</InfoField>
              {isSeniorGrade(detailClass.grade) && (
                <InfoField label="Senior Pathway">
                  {pathwayLabel(detailClass.pathway) || <span className="font-normal italic text-slate-400">Not assigned — core subjects only</span>}
                </InfoField>
              )}
              <InfoField label="Enrolled Learners">
                <span className="font-semibold text-slate-800">{detailClass.students?.length ?? 0}</span>
              </InfoField>
              <InfoField label="Class Teachers">{detailClass.teachers?.length ?? 0}</InfoField>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Class Teachers</p>
              {(detailClass.teachers ?? []).length === 0 ? (
                <p className="rounded-xl border border-dashed border-surface-200 px-3 py-3 text-sm text-slate-400">
                  No teacher has been assigned to this class yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {detailClass.teachers.map(teacher => (
                    <li key={teacher.id} className="flex items-center gap-3 rounded-xl border border-surface-200 px-3 py-2.5">
                      <PersonAvatar name={teacher.fullName} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-800">{teacher.fullName}</p>
                        <p className="truncate text-xs text-slate-400">{teacher.email}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {(detailClass.students?.length ?? 0) > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                This class has {detailClass.students.length} enrolled {detailClass.students.length === 1 ? 'learner' : 'learners'}.
                Move or reassign them before deleting the class.
              </div>
            )}
          </>
        )}
      </DetailDrawer>

      <Modal
        isOpen={showModal}
        onClose={() => { if (!saving) setShowModal(false) }}
        title={editingId ? 'Edit Class' : 'Add Class'}
        actions={[
          <Button key="c" variant="secondary" onClick={() => setShowModal(false)} disabled={saving}>Cancel</Button>,
          <Button key="s" type="submit" form="class-form" disabled={saving}>
            {saving ? 'Saving…' : editingId ? 'Update Class' : 'Create Class'}
          </Button>,
        ]}
      >
        {modalError && <div className="mb-4"><ErrorBanner onClose={() => setModalError('')}>{modalError}</ErrorBanner></div>}
        <form id="class-form" onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Class Name"
            value={form.name}
            onChange={event => setForm({ ...form, name: event.target.value })}
            required
            placeholder="e.g. Grade 4 Mango"
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Grade"
              value={form.grade}
              onChange={event => {
                const grade = event.target.value
                setForm({
                  ...form,
                  grade,
                  pathway: isSeniorGrade(grade) ? form.pathway : '',
                })
              }}
              required
              placeholder="Select class grade"
              options={gradeFormOptions}
              hint="PP1–PP2 through Grade 12. CBC band rules apply automatically."
            />
            <Input
              label="Stream (optional)"
              value={form.stream}
              onChange={event => setForm({ ...form, stream: event.target.value })}
              placeholder="e.g. Mango"
            />
          </div>
          {formBand && (
            <div className="rounded-xl border border-surface-200 bg-surface-50 px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="brand">{formBand.label}</Badge>
                <span className="text-xs font-medium text-slate-600">
                  {formBand.gradeLabel} · {formBand.areaLabel}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">{formBand.description}</p>
            </div>
          )}
          {isSeniorGrade(form.grade) && (
            <Select
              label="Senior Pathway"
              value={form.pathway}
              onChange={event => setForm({ ...form, pathway: event.target.value })}
              placeholder="Select pathway (optional)"
              options={SENIOR_PATHWAYS.map(pathway => ({
                value: pathway.key,
                label: `${pathway.label} · ${pathway.fullLabel}`,
              }))}
              hint="Senior markbooks and report cards show core subjects plus this pathway's subjects. Without a pathway, only core subjects appear."
            />
          )}
        </form>
      </Modal>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => { if (!deleting) setDeleteTarget(null) }}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Class"
        confirmLabel="Delete Class"
        message={`Delete "${deleteTarget?.name ?? ''}"? This cannot be undone. Classes with enrolled learners cannot be deleted.`}
      />
    </Layout>
  )
}
