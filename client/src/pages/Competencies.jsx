import { useCallback, useEffect, useMemo, useState } from 'react'
import Layout from '../components/Layout'
import { Card, Button, Input, Select, TextArea, Modal, EmptyState, SkeletonTable, PageHeader, Badge, ConfirmModal } from '../components/ui'
import Pagination from '../components/Pagination'
import {
  ActiveFilters,
  DetailDrawer,
  DirectorySearch,
  ErrorBanner,
  InfoField,
  StudentPicker,
  formatGrade,
} from '../components/directory'
import { competencyAPI, learningAreaAPI, studentAPI, apiErrorMessage } from '../api'
import { useAuthStore } from '../store'
import { notifySuccess, notifyError } from '../utils/toast'
import {
  ALL_GRADES,
  gradeKey,
  gradeRank,
  gradeSelectLabel,
  isSeniorGrade,
  normalizeGrade,
  normalizePathway,
  pathwayLabel,
} from '../utils/cbc'
import { Award, Plus, Edit2, Trash2, Eye } from 'lucide-react'

const LEVELS = [
  { value: 'DEVELOPING', label: 'Developing', badge: 'warning' },
  { value: 'PROFICIENT', label: 'Proficient', badge: 'info' },
  { value: 'ADVANCED', label: 'Advanced', badge: 'success' },
  { value: 'MASTERED', label: 'Mastered', badge: 'purple' },
]
const LEVEL_BADGE = Object.fromEntries(LEVELS.map(level => [level.value, level.badge]))
const LEVEL_LABEL = Object.fromEntries(LEVELS.map(level => [level.value, level.label]))
const LEVEL_OPTIONS = LEVELS.map(level => ({ value: level.value, label: level.label }))
const EMPTY = { code: '', name: '', description: '', grade: '', learningAreaId: '', studentId: '', level: 'DEVELOPING', evidence: '' }
const PAGE_SIZE = 12
const ICON_ACTION = 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors'

export default function Competencies() {
  const { user } = useAuthStore()
  const isStudent = user?.role === 'STUDENT'
  const canManage = ['ADMIN', 'TEACHER'].includes(user?.role)

  const [competencies, setCompetencies] = useState([])
  const [learningAreas, setLearningAreas] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [gradeFilter, setGradeFilter] = useState('')
  const [areaFilter, setAreaFilter] = useState('')
  const [levelFilter, setLevelFilter] = useState('')
  const [page, setPage] = useState(1)

  const [showModal, setShowModal] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [editingStudentName, setEditingStudentName] = useState('')
  const [saving, setSaving] = useState(false)
  const [modalError, setModalError] = useState('')
  const [form, setForm] = useState(EMPTY)
  const [detailCompetency, setDetailCompetency] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const fetchCompetencies = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      if (isStudent) {
        const { data: meRes } = await studentAPI.getMe()
        const me = meRes?.data
        if (!me) {
          setCompetencies([])
          return
        }
        const res = await competencyAPI.getStudent(me.id)
        const raw = res.data.data?.competencies ?? []
        setCompetencies(raw.map(c => ({ ...c, student: { id: me.id, fullName: me.fullName } })))
        return
      }
      const res = await competencyAPI.getReport()
      const groups = Array.isArray(res.data.data) ? res.data.data : []
      const flat = groups.flatMap(group =>
        (group.competencies ?? []).map(c => ({
          ...c,
          student: { fullName: group.studentName, id: group.studentId },
        }))
      )
      setCompetencies(flat)
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to load competencies.'))
    } finally {
      setLoading(false)
    }
  }, [isStudent])

  const fetchLearningAreas = useCallback(async () => {
    try {
      const { data } = await learningAreaAPI.getAll()
      setLearningAreas(Array.isArray(data?.data) ? data.data : [])
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to load learning areas.'))
    }
  }, [])

  useEffect(() => {
    fetchCompetencies()
    fetchLearningAreas()
  }, [fetchCompetencies, fetchLearningAreas])

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [search])

  const areaMap = useMemo(
    () => Object.fromEntries(learningAreas.map(area => [String(area.id), area])),
    [learningAreas]
  )

  const areaName = useCallback((comp) => {
    const id = comp.learningAreaId != null ? String(comp.learningAreaId) : ''
    return comp.learningArea?.name ?? areaMap[id]?.name ?? (id ? `Learning area #${id}` : '—')
  }, [areaMap])

  const areaOptions = useMemo(() => {
    const names = new Set()
    for (const area of learningAreas) {
      const label = area.name ?? area.code
      if (label) names.add(label)
    }
    for (const comp of competencies) {
      const label = areaName(comp)
      if (label && label !== '—') names.add(label)
    }
    return [...names]
      .sort((a, b) => a.localeCompare(b))
      .map(name => ({ value: name, label: name }))
  }, [learningAreas, competencies, areaName])

  const gradeOptions = useMemo(() => {
    const unique = [...new Set(competencies.map(c => String(c.grade ?? '').trim()).filter(Boolean))]
    unique.sort((a, b) => gradeRank(a) - gradeRank(b) || String(a).localeCompare(String(b)))
    return unique.map(grade => ({
      value: grade,
      label: gradeSelectLabel(grade),
    }))
  }, [competencies])

  const baseFiltered = useMemo(() => {
    const q = debouncedSearch.toLowerCase()
    return competencies.filter(comp => {
      if (gradeFilter && String(comp.grade ?? '').trim() !== gradeFilter) return false
      if (areaFilter && areaName(comp) !== areaFilter) return false
      if (!q) return true
      const haystack = [
        comp.code,
        comp.name,
        comp.description,
        comp.student?.fullName,
        comp.evidence,
        areaName(comp),
      ].filter(Boolean).join(' ').toLowerCase()
      return haystack.includes(q)
    })
  }, [competencies, debouncedSearch, gradeFilter, areaFilter, areaName])

  const levelCounts = useMemo(() => {
    const counts = { ALL: baseFiltered.length }
    for (const level of LEVELS) counts[level.value] = 0
    for (const comp of baseFiltered) {
      if (counts[comp.level] != null) counts[comp.level] += 1
    }
    return counts
  }, [baseFiltered])

  const filtered = useMemo(
    () => (levelFilter ? baseFiltered.filter(comp => comp.level === levelFilter) : baseFiltered),
    [baseFiltered, levelFilter]
  )

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  const visible = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const hasFilters = Boolean(search.trim() || gradeFilter || areaFilter || levelFilter)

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
      label: gradeOptions.find(option => option.value === gradeFilter)?.label ?? formatGrade(gradeFilter),
      onRemove: () => { setGradeFilter(''); setPage(1) },
    })
  }
  if (areaFilter) {
    activeFilters.push({
      key: 'area',
      label: `Learning area: ${areaOptions.find(option => option.value === areaFilter)?.label ?? areaFilter}`,
      onRemove: () => { setAreaFilter(''); setPage(1) },
    })
  }
  if (levelFilter) {
    activeFilters.push({
      key: 'level',
      label: `Level: ${LEVEL_LABEL[levelFilter] ?? levelFilter}`,
      onRemove: () => { setLevelFilter(''); setPage(1) },
    })
  }

  const clearFilters = () => {
    setSearch('')
    setGradeFilter('')
    setAreaFilter('')
    setLevelFilter('')
    setPage(1)
  }

  const openModal = (comp = null) => {
    setModalError('')
    if (comp) {
      setEditingId(comp.id)
      setEditingStudentName(comp.student?.fullName ?? '')
      setForm({
        code: comp.code ?? '',
        name: comp.name ?? '',
        description: comp.description ?? '',
        grade: comp.grade ?? '',
        learningAreaId: comp.learningAreaId != null ? String(comp.learningAreaId) : '',
        studentId: comp.studentId != null ? String(comp.studentId) : (comp.student?.id != null ? String(comp.student.id) : ''),
        level: comp.level ?? 'DEVELOPING',
        evidence: comp.evidence ?? '',
      })
    } else {
      setEditingId(null)
      setEditingStudentName('')
      setForm(EMPTY)
    }
    setShowModal(true)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setModalError('')
    if (!form.code.trim() || !form.name.trim() || !form.description.trim() || !form.grade.trim()) {
      setModalError('Code, name, description, and grade are required.')
      return
    }
    if (!form.learningAreaId) {
      setModalError('Select a learning area.')
      return
    }
    if (!editingId && !form.studentId) {
      setModalError('Select a learner.')
      return
    }
    const payload = {
      code: form.code.trim(),
      name: form.name.trim(),
      description: form.description.trim(),
      grade: form.grade.trim(),
      learningAreaId: Number(form.learningAreaId),
      level: form.level,
      evidence: form.evidence.trim(),
    }
    if (!editingId) payload.studentId = Number(form.studentId)
    setSaving(true)
    try {
      if (editingId) await competencyAPI.update(editingId, payload)
      else await competencyAPI.create(payload)
      setShowModal(false)
      notifySuccess(editingId ? 'Competency updated successfully.' : 'Competency recorded successfully.')
      await fetchCompetencies()
    } catch (err) {
      setModalError(apiErrorMessage(err, 'Failed to save competency.'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await competencyAPI.delete(deleteTarget.id)
      if (detailCompetency?.id === deleteTarget.id) setDetailCompetency(null)
      setDeleteTarget(null)
      notifySuccess('Competency deleted successfully.')
      await fetchCompetencies()
    } catch (err) {
      setDeleteTarget(null)
      notifyError(apiErrorMessage(err, 'Failed to delete competency.'))
    } finally {
      setDeleting(false)
    }
  }

  const renderActions = (comp) => (
    <div className="flex items-center justify-end gap-1" onClick={event => event.stopPropagation()}>
      <button
        type="button"
        onClick={() => setDetailCompetency(comp)}
        className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
        aria-label={`View ${comp.name}`}
        title="View competency"
      >
        <Eye className="h-4 w-4" />
      </button>
      {canManage && (
        <>
          <button
            type="button"
            onClick={() => openModal(comp)}
            className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
            aria-label={`Edit ${comp.name}`}
            title="Edit competency"
          >
            <Edit2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setDeleteTarget(comp)}
            className={`${ICON_ACTION} hover:bg-red-50 hover:text-red-600`}
            aria-label={`Delete ${comp.name}`}
            title="Delete competency"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </>
      )}
    </div>
  )

  const gradeFormOptions = useMemo(() => {
    const current = String(form.grade ?? '').trim()
    if (current && !ALL_GRADES.includes(current)) {
      const currentKey = gradeKey(current)
      return [current, ...ALL_GRADES.filter(grade => gradeKey(grade) !== currentKey)]
        .map(grade => ({ value: grade, label: gradeSelectLabel(grade) }))
    }
    return ALL_GRADES.map(grade => ({ value: grade, label: gradeSelectLabel(grade) }))
  }, [form.grade])

  const learningAreaOptions = useMemo(() => {
    const selectedGrade = normalizeGrade(form.grade)
    let source = learningAreas
    let matchedGrade = false
    if (selectedGrade) {
      const matched = learningAreas.filter(area => gradeKey(area.grade) === gradeKey(selectedGrade))
      if (matched.length > 0) {
        source = matched
        matchedGrade = true
      }
    }
    const scopeLabel = (area) => {
      if (!isSeniorGrade(area.grade)) return ''
      const pathway = normalizePathway(area.pathway)
      return pathway ? pathwayLabel(pathway) : 'Core'
    }
    const ordered = [...source].sort((a, b) => (
      gradeRank(a.grade) - gradeRank(b.grade)
      || (normalizePathway(a.pathway) ? 1 : 0) - (normalizePathway(b.pathway) ? 1 : 0)
      || String(a.name ?? '').localeCompare(String(b.name ?? ''))
    ))
    const map = new Map()
    for (const area of ordered) {
      const baseLabel = area.name ?? area.code ?? `Learning area #${area.id}`
      const scope = scopeLabel(area)
      const label = matchedGrade
        ? `${baseLabel}${scope ? ` · ${scope}` : ''}`
        : `${baseLabel}${area.grade ? ` (${formatGrade(area.grade)}${scope ? ` · ${scope}` : ''})` : ''}`
      map.set(String(area.id), label)
    }
    if (form.learningAreaId && !map.has(String(form.learningAreaId))) {
      const area = areaMap[String(form.learningAreaId)]
      if (area) map.set(String(area.id), area.name ?? `Learning area #${area.id}`)
    }
    return [...map.entries()].map(([value, label]) => ({ value, label }))
  }, [learningAreas, form.grade, form.learningAreaId, areaMap])

  const detailSkills = detailCompetency
    ? (detailCompetency.skills ?? detailCompetency.skillAssessments ?? [])
    : []

  return (
    <Layout>
      <div className="space-y-6">
        <PageHeader
          title="Competencies"
          subtitle={`${competencies.length} ${competencies.length === 1 ? 'competency record' : 'competency records'} · CBC core competency tracking`}
          actions={canManage && <Button onClick={() => openModal()}><Plus className="h-4 w-4" />Add Competency</Button>}
        />

        <ErrorBanner onClose={() => setError('')}>{error}</ErrorBanner>

        <Card>
          <div className="mb-5 space-y-4">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => { setLevelFilter(''); setPage(1) }}
                aria-pressed={!levelFilter}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  !levelFilter
                    ? 'border-brand-300 bg-brand-50 text-brand-700'
                    : 'border-surface-200 bg-white text-slate-600 hover:bg-surface-50'
                }`}
              >
                All levels
                <span className="rounded-full bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-500">
                  {levelCounts.ALL}
                </span>
              </button>
              {LEVELS.map(level => {
                const active = levelFilter === level.value
                return (
                  <button
                    key={level.value}
                    type="button"
                    onClick={() => { setLevelFilter(level.value); setPage(1) }}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-2 rounded-full border px-2 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-brand-300 bg-brand-50'
                        : 'border-surface-200 bg-white hover:bg-surface-50'
                    }`}
                  >
                    <Badge variant={level.badge}>{level.label}</Badge>
                    <span className="pr-1 text-[11px] font-semibold text-slate-500">{levelCounts[level.value]}</span>
                  </button>
                )
              })}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="xl:col-span-2">
                <DirectorySearch
                  value={search}
                  onChange={setSearch}
                  placeholder={isStudent ? 'Search your competencies…' : 'Search learner, competency, code or learning area…'}
                  className=""
                />
              </div>
              <Select
                aria-label="Filter by grade"
                value={gradeFilter}
                placeholder="All grades"
                onChange={event => { setGradeFilter(event.target.value); setPage(1) }}
                options={gradeOptions}
              />
              <Select
                aria-label="Filter by learning area"
                value={areaFilter}
                placeholder="All learning areas"
                onChange={event => { setAreaFilter(event.target.value); setPage(1) }}
                options={areaOptions}
              />
            </div>
            <ActiveFilters filters={activeFilters} onClearAll={hasFilters ? clearFilters : undefined} />
          </div>

          {loading ? (
            <SkeletonTable rows={5} cols={5} />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Award}
              title={hasFilters ? 'No competencies match your filters' : 'No competencies yet'}
              description={hasFilters
                ? 'Try adjusting or clearing your filters.'
                : canManage
                  ? 'Record a competency to start tracking CBC progress for a learner.'
                  : 'No competency records have been recorded for you yet.'}
              action={hasFilters
                ? <Button variant="secondary" onClick={clearFilters}>Clear filters</Button>
                : canManage && <Button onClick={() => openModal()}><Plus className="h-4 w-4" />Add Competency</Button>}
            />
          ) : (
            <>
              <div className="table-wrapper hidden md:block">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Competency</th>
                      <th>Learner</th>
                      <th>Grade</th>
                      <th>Level</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map(comp => (
                      <tr key={comp.id} className="cursor-pointer" onClick={() => setDetailCompetency(comp)}>
                        <td>
                          <div className="min-w-[220px] max-w-[360px]">
                            <div className="flex items-center gap-2">
                              <span className="rounded bg-surface-100 px-2 py-0.5 font-mono text-xs text-slate-600">{comp.code}</span>
                              <p className="truncate font-medium text-slate-800">{comp.name}</p>
                            </div>
                            <p className="mt-1 line-clamp-1 text-xs text-slate-400">
                              {areaName(comp)} · {comp.description}
                            </p>
                          </div>
                        </td>
                        <td className="text-slate-600">{comp.student?.fullName ?? `#${comp.studentId}`}</td>
                        <td className="text-slate-500">{formatGrade(comp.grade)}</td>
                        <td><Badge variant={LEVEL_BADGE[comp.level] ?? 'gray'}>{LEVEL_LABEL[comp.level] ?? comp.level}</Badge></td>
                        <td className="text-right">{renderActions(comp)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 md:hidden">
                {visible.map(comp => (
                  <div
                    key={comp.id}
                    className="cursor-pointer rounded-xl border border-surface-200 p-4 transition-colors hover:border-brand-200 hover:bg-brand-50/20"
                    onClick={() => setDetailCompetency(comp)}
                  >
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                        <Award className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-surface-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">{comp.code}</span>
                          <Badge variant={LEVEL_BADGE[comp.level] ?? 'gray'}>{LEVEL_LABEL[comp.level] ?? comp.level}</Badge>
                        </div>
                        <p className="mt-1 font-semibold text-slate-800">{comp.name}</p>
                        <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{comp.description}</p>
                      </div>
                      {renderActions(comp)}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2 pl-[3.25rem] text-xs text-slate-500">
                      <span className="font-medium text-slate-700">{comp.student?.fullName ?? `#${comp.studentId}`}</span>
                      <span>·</span>
                      <span>{areaName(comp)}</span>
                      <span>·</span>
                      <span>{formatGrade(comp.grade)}</span>
                    </div>
                  </div>
                ))}
              </div>

              <Pagination
                totalItems={filtered.length}
                currentPage={page}
                pageSize={PAGE_SIZE}
                onPageChange={setPage}
                summary={`${competencies.length} total`}
              />
            </>
          )}
        </Card>
      </div>

      <DetailDrawer
        open={Boolean(detailCompetency)}
        onClose={() => setDetailCompetency(null)}
        title={detailCompetency?.name ?? ''}
        subtitle={detailCompetency ? `${detailCompetency.code} · ${detailCompetency.student?.fullName ?? `Learner #${detailCompetency.studentId}`}` : ''}
        leading={(
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <Award className="h-5 w-5" />
          </span>
        )}
        footer={detailCompetency && (
          <>
            <Button variant="secondary" onClick={() => setDetailCompetency(null)}>Close</Button>
            {canManage && (
              <Button onClick={() => { const comp = detailCompetency; setDetailCompetency(null); openModal(comp) }}>
                <Edit2 className="h-4 w-4" />Edit Competency
              </Button>
            )}
          </>
        )}
      >
        {detailCompetency && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={LEVEL_BADGE[detailCompetency.level] ?? 'gray'}>
                {LEVEL_LABEL[detailCompetency.level] ?? detailCompetency.level}
              </Badge>
              <Badge variant="brand">{formatGrade(detailCompetency.grade)}</Badge>
              <span className="rounded bg-surface-100 px-2 py-0.5 font-mono text-xs text-slate-600">{detailCompetency.code}</span>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <InfoField label="Learner">{detailCompetency.student?.fullName ?? `#${detailCompetency.studentId}`}</InfoField>
              <InfoField label="Grade">{formatGrade(detailCompetency.grade)}</InfoField>
              <InfoField label="Learning Area">{areaName(detailCompetency)}</InfoField>
              <InfoField label="Evidence">{detailCompetency.evidence || null}</InfoField>
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Description</p>
              <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-700">{detailCompetency.description}</p>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Skill Assessments ({detailSkills.length})
              </p>
              {detailSkills.length === 0 ? (
                <p className="rounded-xl border border-dashed border-surface-200 px-3 py-3 text-sm text-slate-400">
                  No skill assessments have been recorded for this competency.
                </p>
              ) : (
                <ul className="space-y-2">
                  {detailSkills.map(skill => (
                    <li key={skill.id ?? skill.skillName} className="rounded-xl border border-surface-200 px-3 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-medium text-slate-800">{skill.skillName}</p>
                        <Badge variant={LEVEL_BADGE[skill.level] ?? 'gray'}>
                          {LEVEL_LABEL[skill.level] ?? skill.level}
                        </Badge>
                      </div>
                      {skill.evidence && (
                        <p className="mt-1 line-clamp-2 text-xs text-slate-500">{skill.evidence}</p>
                      )}
                      {(skill.term || skill.year) && (
                        <p className="mt-1 text-[11px] text-slate-400">
                          {skill.term ? `Term ${skill.term}` : ''}{skill.term && skill.year ? ' · ' : ''}{skill.year ?? ''}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </DetailDrawer>

      <Modal
        isOpen={showModal}
        onClose={() => { if (!saving) setShowModal(false) }}
        title={editingId ? 'Edit Competency' : 'Add Competency'}
        size="lg"
        actions={[
          <Button key="c" variant="secondary" onClick={() => setShowModal(false)} disabled={saving}>Cancel</Button>,
          <Button key="s" type="submit" form="competency-form" disabled={saving}>
            {saving ? 'Saving…' : editingId ? 'Update Competency' : 'Add Competency'}
          </Button>,
        ]}
      >
        {modalError && <div className="mb-4"><ErrorBanner onClose={() => setModalError('')}>{modalError}</ErrorBanner></div>}
        <form id="competency-form" onSubmit={handleSubmit} className="space-y-4">
          {editingId ? (
            <StudentPicker
              label="Learner"
              value={form.studentId}
              selectedLabel={editingStudentName}
              onChange={() => {}}
              disabled
            />
          ) : (
            <StudentPicker
              label="Learner"
              required
              value={form.studentId}
              onChange={(value, student) => {
                setForm(prev => ({
                  ...prev,
                  studentId: value,
                  grade: value && !prev.grade && student
                    ? String(student.grade ?? student.class?.grade ?? '')
                    : prev.grade,
                }))
                if (modalError) setModalError('')
              }}
            />
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Grade"
              value={form.grade}
              onChange={event => setForm({ ...form, grade: event.target.value })}
              required
              placeholder="Select grade"
              options={gradeFormOptions}
              hint="Learning areas are filtered to match this CBC grade and band."
            />
            <Select
              label="Learning Area"
              value={form.learningAreaId}
              placeholder={learningAreaOptions.length ? 'Select learning area' : 'No learning areas available'}
              onChange={event => setForm({ ...form, learningAreaId: event.target.value })}
              options={learningAreaOptions}
              required
            />
          </div>
          <Input
            label="Code"
            value={form.code}
            onChange={event => setForm({ ...form, code: event.target.value })}
            required
            placeholder="e.g. MATH-G4-01"
            maxLength={100}
          />
          <Input
            label="Competency Name"
            value={form.name}
            onChange={event => setForm({ ...form, name: event.target.value })}
            required
            placeholder="e.g. Solves multi-step word problems"
          />
          <TextArea
            label="Description"
            rows={3}
            value={form.description}
            onChange={event => setForm({ ...form, description: event.target.value })}
            required
            placeholder="Describe what the learner should be able to demonstrate."
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Level"
              value={form.level}
              onChange={event => setForm({ ...form, level: event.target.value })}
              options={LEVEL_OPTIONS}
              placeholder="Select level"
              required
            />
            <Input
              label="Evidence (optional)"
              value={form.evidence}
              onChange={event => setForm({ ...form, evidence: event.target.value })}
              placeholder="e.g. Class activity, project, oral response"
            />
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => { if (!deleting) setDeleteTarget(null) }}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Competency"
        confirmLabel="Delete Competency"
        message={`Delete "${deleteTarget?.name ?? ''}"? This will also remove all skill assessments linked to it.`}
      />
    </Layout>
  )
}
