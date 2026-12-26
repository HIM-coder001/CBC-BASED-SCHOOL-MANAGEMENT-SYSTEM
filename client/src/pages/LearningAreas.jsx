import { useCallback, useEffect, useMemo, useState } from 'react'
import Layout from '../components/Layout'
import {
  Card, Button, Input, Select, Modal, PageHeader, Badge, StatCard,
  SkeletonTable, EmptyState, ConfirmModal,
} from '../components/ui'
import { DirectorySearch, ErrorBanner } from '../components/directory'
import { learningAreaAPI, apiErrorMessage } from '../api'
import { notifySuccess, notifyError } from '../utils/toast'
import { Plus, Edit2, Trash2, BookOpen, Layers, ListTree, X } from 'lucide-react'

const GRADE_SUGGESTIONS = Array.from({ length: 9 }, (_, index) => `Grade ${index + 1}`)
const ICON_ACTION = 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors'
const DEFAULT_GRADES = Array.from({ length: 9 }, (_, index) => String(index + 1))

const gradeKey = (grade) => String(grade ?? '').trim().toLowerCase().replace(/^grade\s*/, '')

const sortGrades = (values) => [...new Set(values)].sort((a, b) => (
  String(a).localeCompare(String(b), undefined, { numeric: true })
))

const gradeLabel = (grade) => {
  const key = gradeKey(grade)
  if (!key) return 'No grade'
  return /^\d+$/.test(key) ? `Grade ${key}` : String(grade).trim()
}

const areaStrandCount = (area) => area.strands?.length ?? 0
const areaSubStrandCount = (area) => (
  (area.strands ?? []).reduce((sum, strand) => sum + (strand.subStrands?.length ?? 0), 0)
)

export default function LearningAreas() {
  const [areas, setAreas] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [gradeFilter, setGradeFilter] = useState('')

  const [areaModalOpen, setAreaModalOpen] = useState(false)
  const [editingArea, setEditingArea] = useState(null)
  const [areaForm, setAreaForm] = useState({ name: '', grade: '' })
  const [areaError, setAreaError] = useState('')
  const [savingArea, setSavingArea] = useState(false)

  const [deleteAreaTarget, setDeleteAreaTarget] = useState(null)
  const [deletingArea, setDeletingArea] = useState(false)

  const [manageAreaId, setManageAreaId] = useState(null)
  const [newStrandName, setNewStrandName] = useState('')
  const [strandError, setStrandError] = useState('')
  const [savingStrand, setSavingStrand] = useState(false)
  const [subStrandDrafts, setSubStrandDrafts] = useState({})
  const [confirmTarget, setConfirmTarget] = useState(null)
  const [deletingTarget, setDeletingTarget] = useState(false)

  const load = useCallback(async () => {
    setError('')
    try {
      const { data } = await learningAreaAPI.getAll()
      setAreas(Array.isArray(data?.data) ? data.data : [])
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to load learning areas.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const gradeOptions = useMemo(() => {
    const grades = sortGrades([
      ...DEFAULT_GRADES,
      ...areas.map((area) => String(area.grade ?? '').trim()).filter(Boolean),
    ])
    return grades.map((grade) => ({ value: grade, label: gradeLabel(grade) }))
  }, [areas])

  const stats = useMemo(() => ({
    areas: areas.length,
    strands: areas.reduce((sum, area) => sum + areaStrandCount(area), 0),
    subStrands: areas.reduce((sum, area) => sum + areaSubStrandCount(area), 0),
    grades: new Set(areas.map((area) => gradeKey(area.grade)).filter(Boolean)).size,
  }), [areas])

  const filteredAreas = useMemo(() => {
    const query = search.trim().toLowerCase()
    return areas
      .filter((area) => {
        if (gradeFilter && gradeKey(area.grade) !== gradeKey(gradeFilter)) return false
        if (!query) return true
        const haystack = [
          area.name,
          gradeLabel(area.grade),
          ...(area.strands ?? []).map((strand) => strand.name),
          ...(area.strands ?? []).flatMap((strand) => (strand.subStrands ?? []).map((sub) => sub.name)),
        ].filter(Boolean).join(' ').toLowerCase()
        return haystack.includes(query)
      })
      .sort((left, right) => (
        String(gradeKey(left.grade)).localeCompare(String(gradeKey(right.grade)), undefined, { numeric: true })
        || String(left.name ?? '').localeCompare(String(right.name ?? ''))
      ))
  }, [areas, search, gradeFilter])

  const manageArea = useMemo(
    () => areas.find((area) => area.id === manageAreaId) ?? null,
    [areas, manageAreaId]
  )

  const openAddArea = (presetGrade = '') => {
    setEditingArea(null)
    setAreaForm({ name: '', grade: presetGrade || gradeFilter || '' })
    setAreaError('')
    setAreaModalOpen(true)
  }

  const openEditArea = (area) => {
    setEditingArea(area)
    setAreaForm({ name: area.name ?? '', grade: String(area.grade ?? '') })
    setAreaError('')
    setAreaModalOpen(true)
  }

  const closeAreaModal = () => {
    if (savingArea) return
    setAreaModalOpen(false)
    setAreaError('')
  }

  const handleAreaSubmit = async (event) => {
    event.preventDefault()
    setAreaError('')
    const payload = { name: areaForm.name.trim(), grade: areaForm.grade.trim() }
    if (!payload.name || !payload.grade) {
      setAreaError('Learning area name and grade are required.')
      return
    }
    setSavingArea(true)
    try {
      if (editingArea) await learningAreaAPI.update(editingArea.id, payload)
      else await learningAreaAPI.create(payload)
      await load()
      setAreaModalOpen(false)
      notifySuccess(editingArea ? 'Learning area updated.' : 'Learning area created.')
    } catch (err) {
      setAreaError(apiErrorMessage(err, 'Failed to save learning area.'))
    } finally {
      setSavingArea(false)
    }
  }

  const handleDeleteArea = async () => {
    if (!deleteAreaTarget) return
    setDeletingArea(true)
    try {
      await learningAreaAPI.delete(deleteAreaTarget.id)
      if (manageAreaId === deleteAreaTarget.id) setManageAreaId(null)
      setDeleteAreaTarget(null)
      await load()
      notifySuccess('Learning area deleted.')
    } catch (err) {
      setDeleteAreaTarget(null)
      notifyError(apiErrorMessage(err, 'Failed to delete learning area.'))
    } finally {
      setDeletingArea(false)
    }
  }

  const openManage = (area) => {
    setManageAreaId(area.id)
    setNewStrandName('')
    setStrandError('')
    setSubStrandDrafts({})
  }

  const closeManage = () => {
    if (savingStrand || deletingTarget) return
    setManageAreaId(null)
    setStrandError('')
  }

  const handleAddStrand = async (event) => {
    event.preventDefault()
    if (!manageArea || savingStrand) return
    const name = newStrandName.trim()
    if (!name) {
      setStrandError('Enter a strand name.')
      return
    }
    setSavingStrand(true)
    setStrandError('')
    try {
      await learningAreaAPI.createStrand(manageArea.id, { name })
      setNewStrandName('')
      await load()
      notifySuccess('Strand added.')
    } catch (err) {
      setStrandError(apiErrorMessage(err, 'Failed to add strand.'))
    } finally {
      setSavingStrand(false)
    }
  }

  const handleAddSubStrand = async (event, strand) => {
    event.preventDefault()
    const name = String(subStrandDrafts[strand.id] ?? '').trim()
    if (!name) return
    try {
      await learningAreaAPI.createSubStrand(strand.id, { name })
      setSubStrandDrafts((current) => ({ ...current, [strand.id]: '' }))
      await load()
      notifySuccess('Sub-strand added.')
    } catch (err) {
      notifyError(apiErrorMessage(err, 'Failed to add sub-strand.'))
    }
  }

  const handleDeleteTarget = async () => {
    if (!confirmTarget) return
    setDeletingTarget(true)
    try {
      if (confirmTarget.type === 'strand') await learningAreaAPI.deleteStrand(confirmTarget.id)
      else await learningAreaAPI.deleteSubStrand(confirmTarget.id)
      setConfirmTarget(null)
      await load()
      notifySuccess(confirmTarget.type === 'strand' ? 'Strand deleted.' : 'Sub-strand deleted.')
    } catch (err) {
      setConfirmTarget(null)
      notifyError(apiErrorMessage(err, 'Failed to delete item.'))
    } finally {
      setDeletingTarget(false)
    }
  }

  const renderActions = (area) => (
    <div className="flex items-center justify-end gap-1" onClick={(event) => event.stopPropagation()}>
      <button
        type="button"
        onClick={() => openManage(area)}
        className={`${ICON_ACTION} hover:bg-violet-50 hover:text-violet-600`}
        aria-label={`Manage strands for ${area.name}`}
        title="Manage strands"
      >
        <Layers className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => openEditArea(area)}
        className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
        aria-label={`Edit ${area.name}`}
        title="Edit learning area"
      >
        <Edit2 className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => setDeleteAreaTarget(area)}
        className={`${ICON_ACTION} hover:bg-red-50 hover:text-red-600`}
        aria-label={`Delete ${area.name}`}
        title="Delete learning area"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  )

  const hasFilters = Boolean(search.trim() || gradeFilter)

  return (
    <Layout>
      <div className="space-y-6">
        <PageHeader
          title="Learning Areas"
          subtitle="Manage CBC learning areas and strands used in grades, competencies and report cards"
          actions={<Button onClick={() => openAddArea()}><Plus className="h-4 w-4" />Add Learning Area</Button>}
        />

        <ErrorBanner onClose={() => setError('')}>{error}</ErrorBanner>

        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          <StatCard title="Learning Areas" value={stats.areas} icon={BookOpen} color="brand" />
          <StatCard title="Strands" value={stats.strands} icon={Layers} color="violet" />
          <StatCard title="Sub-strands" value={stats.subStrands} icon={ListTree} color="emerald" />
          <StatCard title="Grades Covered" value={stats.grades} icon={BookOpen} color="amber" />
        </div>

        <Card>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end">
            <DirectorySearch
              value={search}
              onChange={setSearch}
              placeholder="Search learning areas, strands or sub-strands…"
            />
            <div className="sm:w-52">
              <Select
                aria-label="Filter by grade"
                value={gradeFilter}
                placeholder="All grades"
                onChange={(event) => setGradeFilter(event.target.value)}
                options={gradeOptions}
              />
            </div>
            {hasFilters && (
              <Button
                variant="secondary"
                onClick={() => { setSearch(''); setGradeFilter('') }}
              >
                Clear
              </Button>
            )}
          </div>

          {loading ? (
            <SkeletonTable rows={6} cols={5} />
          ) : filteredAreas.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title={hasFilters ? 'No learning areas found' : 'No learning areas yet'}
              description={hasFilters
                ? 'Try another grade or search term, or add a learning area for this grade.'
                : 'Add learning areas before teachers enter KJSEA marks or competencies.'}
              action={(
                <Button onClick={() => openAddArea(gradeFilter)}>
                  <Plus className="h-4 w-4" />
                  Add Learning Area
                </Button>
              )}
            />
          ) : (
            <>
              <div className="table-wrapper hidden md:block">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Learning Area</th>
                      <th>Grade</th>
                      <th>Strands</th>
                      <th>Sub-strands</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAreas.map((area) => (
                      <tr key={area.id} className="cursor-pointer" onClick={() => openManage(area)}>
                        <td>
                          <div className="flex min-w-[180px] items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                              <BookOpen className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-medium text-slate-800">{area.name}</p>
                              <p className="text-xs text-slate-400">CBC curriculum</p>
                            </div>
                          </div>
                        </td>
                        <td><Badge variant="brand">{gradeLabel(area.grade)}</Badge></td>
                        <td className="text-slate-600">{areaStrandCount(area)}</td>
                        <td className="text-slate-600">{areaSubStrandCount(area)}</td>
                        <td className="text-right">{renderActions(area)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 md:hidden">
                {filteredAreas.map((area) => (
                  <div
                    key={area.id}
                    className="rounded-xl border border-surface-200 p-4 transition-colors hover:border-brand-200 hover:bg-brand-50/20"
                    onClick={() => openManage(area)}
                  >
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                        <BookOpen className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-slate-800">{area.name}</p>
                        <p className="text-xs text-slate-500">{gradeLabel(area.grade)}</p>
                      </div>
                      {renderActions(area)}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2 pl-[3.25rem]">
                      <Badge variant="gray">{areaStrandCount(area)} strands</Badge>
                      <Badge variant="gray">{areaSubStrandCount(area)} sub-strands</Badge>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </Card>
      </div>

      <Modal
        isOpen={areaModalOpen}
        onClose={closeAreaModal}
        title={editingArea ? 'Edit Learning Area' : 'Add Learning Area'}
        actions={[
          <Button key="c" variant="secondary" onClick={closeAreaModal} disabled={savingArea}>Cancel</Button>,
          <Button key="s" type="submit" form="learning-area-form" disabled={savingArea}>
            {savingArea ? 'Saving…' : editingArea ? 'Update Learning Area' : 'Create Learning Area'}
          </Button>,
        ]}
      >
        {areaError && <div className="mb-4"><ErrorBanner onClose={() => setAreaError('')}>{areaError}</ErrorBanner></div>}
        <form id="learning-area-form" onSubmit={handleAreaSubmit} className="space-y-4">
          <Input
            label="Learning Area Name"
            value={areaForm.name}
            onChange={(event) => setAreaForm({ ...areaForm, name: event.target.value })}
            required
            placeholder="e.g. Environmental Activities"
            hint="Use the official CBC learning area name so report cards match KNEC."
          />
          <Input
            label="Grade"
            value={areaForm.grade}
            onChange={(event) => setAreaForm({ ...areaForm, grade: event.target.value })}
            required
            list="learning-area-grades"
            placeholder="e.g. Grade 2 or 2"
            hint="Learning areas appear for classes in this grade."
          />
          <datalist id="learning-area-grades">
            {GRADE_SUGGESTIONS.map((grade) => <option key={grade} value={grade} />)}
          </datalist>
          {!editingArea && (
            <p className="rounded-xl border border-surface-200 bg-surface-50 px-3 py-2.5 text-xs text-slate-500">
              After saving, open <span className="font-semibold text-slate-700">Manage strands</span> to add strands and sub-strands.
            </p>
          )}
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(manageAreaId)}
        onClose={closeManage}
        title={manageArea ? `${manageArea.name} · ${gradeLabel(manageArea.grade)}` : 'Manage Strands'}
        size="lg"
        actions={[
          <Button key="close" variant="secondary" onClick={closeManage} disabled={savingStrand || deletingTarget}>
            Close
          </Button>,
        ]}
      >
        {manageArea && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-surface-200 bg-surface-50 px-4 py-3">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Strands</p>
                <p className="mt-0.5 text-xl font-bold text-slate-800">{areaStrandCount(manageArea)}</p>
              </div>
              <div className="rounded-xl border border-surface-200 bg-surface-50 px-4 py-3">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Sub-strands</p>
                <p className="mt-0.5 text-xl font-bold text-slate-800">{areaSubStrandCount(manageArea)}</p>
              </div>
            </div>

            <form onSubmit={handleAddStrand} className="rounded-xl border border-surface-200 p-4">
              <p className="mb-2 text-sm font-semibold text-slate-700">Add Strand</p>
              {strandError && <p className="mb-2 text-xs text-red-500">{strandError}</p>}
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  className="input-field flex-1"
                  value={newStrandName}
                  onChange={(event) => setNewStrandName(event.target.value)}
                  placeholder="e.g. Weather"
                  maxLength={191}
                  aria-label="New strand name"
                />
                <Button type="submit" disabled={savingStrand}>
                  <Plus className="h-4 w-4" />
                  {savingStrand ? 'Adding…' : 'Add Strand'}
                </Button>
              </div>
            </form>

            {(manageArea.strands ?? []).length === 0 ? (
              <div className="rounded-xl border border-dashed border-surface-200 px-4 py-8 text-center">
                <Layers className="mx-auto mb-2 h-6 w-6 text-slate-300" />
                <p className="text-sm font-medium text-slate-600">No strands yet</p>
                <p className="mt-1 text-xs text-slate-400">Add the first strand above, then add its sub-strands.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {(manageArea.strands ?? []).map((strand) => (
                  <div key={strand.id} className="rounded-xl border border-surface-200 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800">{strand.name}</p>
                        <p className="text-xs text-slate-400">
                          {(strand.subStrands ?? []).length} {(strand.subStrands ?? []).length === 1 ? 'sub-strand' : 'sub-strands'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setConfirmTarget({ type: 'strand', id: strand.id, name: strand.name })}
                        className={`${ICON_ACTION} shrink-0 hover:bg-red-50 hover:text-red-600`}
                        aria-label={`Delete strand ${strand.name}`}
                        title="Delete strand"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {(strand.subStrands ?? []).length === 0 ? (
                        <span className="text-xs italic text-slate-400">No sub-strands yet</span>
                      ) : (
                        (strand.subStrands ?? []).map((subStrand) => (
                          <span
                            key={subStrand.id}
                            className="inline-flex items-center gap-1 rounded-full bg-surface-100 py-1 pl-2.5 pr-1 text-xs text-slate-600"
                          >
                            {subStrand.name}
                            <button
                              type="button"
                              onClick={() => setConfirmTarget({ type: 'subStrand', id: subStrand.id, name: subStrand.name })}
                              className="rounded-full p-0.5 text-slate-400 transition-colors hover:bg-red-100 hover:text-red-600"
                              aria-label={`Delete sub-strand ${subStrand.name}`}
                              title="Delete sub-strand"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))
                      )}
                    </div>

                    <form onSubmit={(event) => handleAddSubStrand(event, strand)} className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <input
                        className="input-field flex-1 py-2 text-xs"
                        value={subStrandDrafts[strand.id] ?? ''}
                        onChange={(event) => setSubStrandDrafts((current) => ({ ...current, [strand.id]: event.target.value }))}
                        placeholder="Add sub-strand…"
                        maxLength={191}
                        aria-label={`New sub-strand for ${strand.name}`}
                      />
                      <Button type="submit" variant="secondary" size="sm" disabled={!String(subStrandDrafts[strand.id] ?? '').trim()}>
                        <Plus className="h-3.5 w-3.5" />
                        Add
                      </Button>
                    </form>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmModal
        isOpen={Boolean(deleteAreaTarget)}
        onClose={() => { if (!deletingArea) setDeleteAreaTarget(null) }}
        onConfirm={handleDeleteArea}
        loading={deletingArea}
        title="Delete Learning Area"
        confirmLabel="Delete Learning Area"
        message={`Delete "${deleteAreaTarget?.name ?? ''}" and its strands? Learning areas already used by assessments or competencies cannot be deleted.`}
      />

      <ConfirmModal
        isOpen={Boolean(confirmTarget)}
        onClose={() => { if (!deletingTarget) setConfirmTarget(null) }}
        onConfirm={handleDeleteTarget}
        loading={deletingTarget}
        title={confirmTarget?.type === 'strand' ? 'Delete Strand' : 'Delete Sub-strand'}
        confirmLabel="Delete"
        message={`Delete "${confirmTarget?.name ?? ''}"? This cannot be undone.`}
      />
    </Layout>
  )
}
