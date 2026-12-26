import { useCallback, useEffect, useMemo, useState } from 'react'
import Layout from '../components/Layout'
import {
  Card, Button, Input, Select, Modal, PageHeader, Badge, StatCard,
  SkeletonTable, EmptyState, ConfirmModal,
} from '../components/ui'
import { DirectorySearch, ErrorBanner } from '../components/directory'
import { learningAreaAPI, apiErrorMessage } from '../api'
import { notifySuccess, notifyError } from '../utils/toast'
import {
  ALL_GRADES,
  CBC_BANDS,
  CBC_BAND_BY_KEY,
  CBC_CORE_COMPETENCIES,
  SENIOR_PATHWAYS,
  formatGrade,
  gradeBand,
  gradeKey,
  gradeRank,
  gradeSelectLabel,
  isSeniorGrade,
  normalizeGrade,
  normalizePathway,
  pathwayLabel,
} from '../utils/cbc'
import { Plus, Edit2, Trash2, BookOpen, Layers, ListTree, X, RefreshCw, GraduationCap } from 'lucide-react'

const ICON_ACTION = 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors'
const PATHWAY_ORDER = { STEM: 1, SOCIAL_SCIENCES: 2, ARTS_SPORTS_SCIENCE: 3 }
const PATHWAY_BADGE = { STEM: 'info', SOCIAL_SCIENCES: 'purple', ARTS_SPORTS_SCIENCE: 'warning' }

const BAND_STYLES = {
  PRE_PRIMARY: {
    icon: 'bg-amber-50 text-amber-600',
    active: 'border-amber-300 bg-amber-50/70 ring-2 ring-amber-100',
  },
  LOWER_PRIMARY: {
    icon: 'bg-emerald-50 text-emerald-600',
    active: 'border-emerald-300 bg-emerald-50/70 ring-2 ring-emerald-100',
  },
  UPPER_PRIMARY: {
    icon: 'bg-sky-50 text-sky-600',
    active: 'border-sky-300 bg-sky-50/70 ring-2 ring-sky-100',
  },
  JUNIOR_SCHOOL: {
    icon: 'bg-violet-50 text-violet-600',
    active: 'border-violet-300 bg-violet-50/70 ring-2 ring-violet-100',
  },
  SENIOR_SCHOOL: {
    icon: 'bg-brand-50 text-brand-600',
    active: 'border-brand-300 bg-brand-50/70 ring-2 ring-brand-100',
  },
}

const areaStrandCount = (area) => area.strands?.length ?? 0
const areaSubStrandCount = (area) => (
  (area.strands ?? []).reduce((sum, strand) => sum + (strand.subStrands?.length ?? 0), 0)
)
const areaBand = (area) => gradeBand(area.grade)
const areaPathway = (area) => (
  areaBand(area)?.key === 'SENIOR_SCHOOL' ? normalizePathway(area.pathway) : null
)
const areaPathwayRank = (area) => {
  const pathway = areaPathway(area)
  return pathway ? PATHWAY_ORDER[pathway] ?? 9 : 0
}
const areaScopeLabel = (area) => {
  const band = areaBand(area)
  if (!band) return 'CBC curriculum'
  if (band.key === 'SENIOR_SCHOOL') {
    const pathway = areaPathway(area)
    return pathway ? `${pathwayLabel(pathway)} pathway` : 'Senior core subject'
  }
  return band.areaLabel
}

export default function LearningAreas() {
  const [areas, setAreas] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [bandFilter, setBandFilter] = useState('')
  const [gradeFilter, setGradeFilter] = useState('')
  const [pathwayFilter, setPathwayFilter] = useState('')

  const [syncConfirmOpen, setSyncConfirmOpen] = useState(false)
  const [syncing, setSyncing] = useState(false)

  const [areaModalOpen, setAreaModalOpen] = useState(false)
  const [editingArea, setEditingArea] = useState(null)
  const [areaForm, setAreaForm] = useState({ name: '', grade: '', pathway: '' })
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
    const known = new Set(ALL_GRADES.map((grade) => gradeKey(grade)))
    const extras = []
    for (const area of areas) {
      const raw = String(area.grade ?? '').trim()
      if (!raw) continue
      const normalized = normalizeGrade(raw)
      if (!known.has(gradeKey(normalized))) {
        known.add(gradeKey(normalized))
        extras.push(normalized)
      }
    }
    return [...ALL_GRADES, ...extras]
      .sort((a, b) => gradeRank(a) - gradeRank(b) || String(a).localeCompare(String(b)))
      .map((grade) => ({ value: grade, label: gradeSelectLabel(grade) }))
  }, [areas])

  const formGradeOptions = useMemo(() => {
    const current = normalizeGrade(areaForm.grade)
    const grades = current && !ALL_GRADES.includes(current) ? [...ALL_GRADES, current] : ALL_GRADES
    return grades.map((grade) => ({ value: grade, label: gradeSelectLabel(grade) }))
  }, [areaForm.grade])

  const stats = useMemo(() => ({
    areas: areas.length,
    strands: areas.reduce((sum, area) => sum + areaStrandCount(area), 0),
    subStrands: areas.reduce((sum, area) => sum + areaSubStrandCount(area), 0),
    grades: new Set(areas.map((area) => gradeKey(area.grade)).filter(Boolean)).size,
  }), [areas])

  const bandCounts = useMemo(() => {
    const counts = Object.fromEntries(CBC_BANDS.map((band) => [band.key, { areas: 0, grades: new Set() }]))
    for (const area of areas) {
      const band = areaBand(area)
      if (!band) continue
      counts[band.key].areas += 1
      counts[band.key].grades.add(gradeKey(area.grade))
    }
    return CBC_BANDS.map((band) => ({
      ...band,
      count: counts[band.key].areas,
      coveredGrades: counts[band.key].grades.size,
    }))
  }, [areas])

  const showPathwayFilter = bandFilter === 'SENIOR_SCHOOL'
    || isSeniorGrade(gradeFilter)
    || (!bandFilter && !gradeFilter)

  const pathwayOptions = useMemo(() => [
    ...SENIOR_PATHWAYS.map((pathway) => ({
      value: pathway.key,
      label: `${pathway.label} pathway`,
    })),
    { value: 'CORE', label: 'Core subjects (all pathways)' },
  ], [])

  const filteredAreas = useMemo(() => {
    const query = search.trim().toLowerCase()
    return areas
      .filter((area) => {
        const band = areaBand(area)
        if (bandFilter && band?.key !== bandFilter) return false
        if (gradeFilter && gradeKey(area.grade) !== gradeKey(gradeFilter)) return false
        if (pathwayFilter) {
          if (band?.key !== 'SENIOR_SCHOOL') return false
          const pathway = areaPathway(area)
          if (pathwayFilter === 'CORE' ? Boolean(pathway) : pathway !== pathwayFilter) return false
        }
        if (!query) return true
        const haystack = [
          area.name,
          formatGrade(area.grade),
          band?.label,
          areaScopeLabel(area),
          ...(area.strands ?? []).map((strand) => strand.name),
          ...(area.strands ?? []).flatMap((strand) => (strand.subStrands ?? []).map((sub) => sub.name)),
        ].filter(Boolean).join(' ').toLowerCase()
        return haystack.includes(query)
      })
      .sort((left, right) => (
        gradeRank(left.grade) - gradeRank(right.grade)
        || areaPathwayRank(left) - areaPathwayRank(right)
        || String(left.name ?? '').localeCompare(String(right.name ?? ''))
      ))
  }, [areas, search, bandFilter, gradeFilter, pathwayFilter])

  const manageArea = useMemo(
    () => areas.find((area) => area.id === manageAreaId) ?? null,
    [areas, manageAreaId]
  )

  const selectedFormBand = gradeBand(areaForm.grade)

  const toggleBand = (bandKey) => {
    setBandFilter((current) => (current === bandKey ? '' : bandKey))
    setGradeFilter('')
    if (bandKey !== 'SENIOR_SCHOOL') setPathwayFilter('')
  }

  const handleGradeFilterChange = (value) => {
    setGradeFilter(value)
    if (value) {
      const band = gradeBand(value)
      setBandFilter(band?.key ?? '')
      if (band?.key !== 'SENIOR_SCHOOL') setPathwayFilter('')
    }
  }

  const clearFilters = () => {
    setSearch('')
    setBandFilter('')
    setGradeFilter('')
    setPathwayFilter('')
  }

  const openAddArea = (presetGrade = '') => {
    const fallbackBand = bandFilter ? CBC_BAND_BY_KEY[bandFilter] : null
    const defaultGrade = presetGrade || gradeFilter || fallbackBand?.grades[0] || ''
    setEditingArea(null)
    setAreaForm({ name: '', grade: normalizeGrade(defaultGrade), pathway: '' })
    setAreaError('')
    setAreaModalOpen(true)
  }

  const openEditArea = (area) => {
    setEditingArea(area)
    setAreaForm({
      name: area.name ?? '',
      grade: normalizeGrade(area.grade),
      pathway: normalizePathway(area.pathway) ?? '',
    })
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
    const grade = normalizeGrade(areaForm.grade)
    const senior = isSeniorGrade(grade)
    const payload = {
      name: areaForm.name.trim(),
      grade,
      pathway: senior ? (normalizePathway(areaForm.pathway) ?? null) : null,
    }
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

  const handleSyncCatalog = async () => {
    if (syncing) return
    setSyncing(true)
    try {
      const { data } = await learningAreaAPI.syncCatalog()
      setSyncConfirmOpen(false)
      await load()
      notifySuccess(data?.message || 'CBC catalog synced.')
    } catch (err) {
      setSyncConfirmOpen(false)
      notifyError(apiErrorMessage(err, 'Failed to sync the CBC catalog.'))
    } finally {
      setSyncing(false)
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

  const renderPathwayBadge = (area) => {
    if (areaBand(area)?.key !== 'SENIOR_SCHOOL') return null
    const pathway = areaPathway(area)
    if (!pathway) return <Badge variant="success">Core</Badge>
    return <Badge variant={PATHWAY_BADGE[pathway] ?? 'purple'}>{pathwayLabel(pathway)}</Badge>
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

  const hasFilters = Boolean(search.trim() || bandFilter || gradeFilter || pathwayFilter)
  const manageBand = manageArea ? areaBand(manageArea) : null

  return (
    <Layout>
      <div className="space-y-6">
        <PageHeader
          title="Learning Areas"
          subtitle="CBC activity areas and learning areas from Pre-Primary to Senior School pathways"
          actions={(
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" onClick={() => setSyncConfirmOpen(true)} disabled={syncing}>
                <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Syncing…' : 'Sync CBC Catalog'}
              </Button>
              <Button onClick={() => openAddArea()}>
                <Plus className="h-4 w-4" />
                Add Learning Area
              </Button>
            </div>
          )}
        />

        <ErrorBanner onClose={() => setError('')}>{error}</ErrorBanner>

        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          <StatCard title="Learning Areas" value={stats.areas} icon={BookOpen} color="brand" />
          <StatCard title="Strands" value={stats.strands} icon={Layers} color="violet" />
          <StatCard title="Sub-strands" value={stats.subStrands} icon={ListTree} color="emerald" />
          <StatCard title="Grades Covered" value={`${stats.grades}/${ALL_GRADES.length}`} icon={GraduationCap} color="amber" />
        </div>

        <div>
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-700">CBC Bands</h2>
              <p className="text-xs text-slate-400">Select a band to focus the curriculum areas below.</p>
            </div>
            {bandFilter && (
              <button
                type="button"
                onClick={() => toggleBand(bandFilter)}
                className="text-xs font-medium text-brand-600 hover:text-brand-700"
              >
                Show all bands
              </button>
            )}
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
            {bandCounts.map((band) => {
              const active = bandFilter === band.key
              const style = BAND_STYLES[band.key]
              const complete = band.coveredGrades === band.grades.length && band.count > 0
              return (
                <button
                  key={band.key}
                  type="button"
                  onClick={() => toggleBand(band.key)}
                  aria-pressed={active}
                  className={`rounded-2xl border bg-white p-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-sm ${
                    active ? style.active : 'border-surface-200 hover:border-surface-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${style.icon}`}>
                      {band.key === 'SENIOR_SCHOOL' ? <GraduationCap className="h-4 w-4" /> : <BookOpen className="h-4 w-4" />}
                    </span>
                    <Badge variant={complete ? 'success' : band.count > 0 ? 'warning' : 'gray'}>
                      {band.coveredGrades}/{band.grades.length} grades
                    </Badge>
                  </div>
                  <p className="mt-3 text-sm font-semibold text-slate-800">{band.label}</p>
                  <p className="text-xs text-slate-500">{band.gradeLabel} · {band.areaLabel}</p>
                  <p className="mt-1.5 text-xs font-medium text-slate-400">
                    {band.count} {band.count === 1 ? 'area' : 'areas'}
                  </p>
                </button>
              )
            })}
          </div>
        </div>

        {bandFilter === 'SENIOR_SCHOOL' && (
          <Card className="border-brand-100 bg-brand-50/30">
            <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
              <div>
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
                    <GraduationCap className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-slate-800">Senior School Pathways</p>
                    <p className="text-xs text-slate-500">Core subjects are taken by every learner; pathway subjects depend on the class pathway.</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setPathwayFilter((current) => (current === 'CORE' ? '' : 'CORE'))}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      pathwayFilter === 'CORE'
                        ? 'border-brand-300 bg-brand-100 text-brand-700'
                        : 'border-surface-200 bg-white text-slate-600 hover:border-brand-200'
                    }`}
                  >
                    Core subjects
                  </button>
                  {SENIOR_PATHWAYS.map((pathway) => {
                    const active = pathwayFilter === pathway.key
                    return (
                      <button
                        key={pathway.key}
                        type="button"
                        onClick={() => setPathwayFilter((current) => (current === pathway.key ? '' : pathway.key))}
                        className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                          active
                            ? 'border-brand-300 bg-brand-100 text-brand-700'
                            : 'border-surface-200 bg-white text-slate-600 hover:border-brand-200'
                        }`}
                        title={pathway.fullLabel}
                      >
                        {pathway.label}
                      </button>
                    )
                  })}
                </div>
                <div className="mt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Core competencies</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {CBC_CORE_COMPETENCIES.map((competency) => (
                      <span key={competency} className="rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 ring-1 ring-surface-200">
                        {competency}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                {SENIOR_PATHWAYS.map((pathway) => {
                  const count = areas.filter((area) => areaBand(area)?.key === 'SENIOR_SCHOOL' && areaPathway(area) === pathway.key).length
                  return (
                    <div key={pathway.key} className="rounded-xl border border-surface-200 bg-white p-3">
                      <p className="text-sm font-semibold text-slate-800">{pathway.label}</p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-500">{pathway.description}</p>
                      <p className="mt-2 text-xs font-medium text-brand-600">{count} subjects across Grades 10–12</p>
                    </div>
                  )
                })}
              </div>
            </div>
          </Card>
        )}

        <Card>
          <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-end">
            <DirectorySearch
              value={search}
              onChange={setSearch}
              placeholder="Search learning areas, strands or sub-strands…"
            />
            <div className="sm:w-60">
              <Select
                aria-label="Filter by grade"
                value={gradeFilter}
                placeholder="All grades"
                onChange={(event) => handleGradeFilterChange(event.target.value)}
                options={gradeOptions}
              />
            </div>
            {showPathwayFilter && (
              <div className="sm:w-64">
                <Select
                  aria-label="Filter by Senior School pathway"
                  value={pathwayFilter}
                  placeholder="All pathways"
                  onChange={(event) => setPathwayFilter(event.target.value)}
                  options={pathwayOptions}
                />
              </div>
            )}
            {hasFilters && (
              <Button variant="secondary" onClick={clearFilters}>
                Clear
              </Button>
            )}
          </div>

          {loading ? (
            <SkeletonTable rows={6} cols={6} />
          ) : filteredAreas.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title={hasFilters ? 'No learning areas found' : 'No learning areas yet'}
              description={hasFilters
                ? 'Try another band, grade, pathway or search term, or add a learning area for this scope.'
                : 'Sync the official CBC catalog to load all activity areas and learning areas for PP1 to Grade 12.'}
              action={hasFilters ? (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button variant="secondary" onClick={clearFilters}>Clear filters</Button>
                  <Button onClick={() => openAddArea(gradeFilter)}>
                    <Plus className="h-4 w-4" />
                    Add Learning Area
                  </Button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button onClick={() => setSyncConfirmOpen(true)}>
                    <RefreshCw className="h-4 w-4" />
                    Sync CBC Catalog
                  </Button>
                  <Button variant="secondary" onClick={() => openAddArea()}>
                    <Plus className="h-4 w-4" />
                    Add Learning Area
                  </Button>
                </div>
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
                      <th>Band / Pathway</th>
                      <th>Strands</th>
                      <th>Sub-strands</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAreas.map((area) => {
                      const band = areaBand(area)
                      const pathway = areaPathway(area)
                      return (
                        <tr key={area.id} className="cursor-pointer" onClick={() => openManage(area)}>
                          <td>
                            <div className="flex min-w-[190px] items-center gap-3">
                              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                                band ? BAND_STYLES[band.key].icon : 'bg-brand-50 text-brand-600'
                              }`}>
                                <BookOpen className="h-4 w-4" />
                              </span>
                              <div className="min-w-0">
                                <p className="truncate font-medium text-slate-800">{area.name}</p>
                                <p className="text-xs text-slate-400">{areaScopeLabel(area)}</p>
                              </div>
                            </div>
                          </td>
                          <td><Badge variant="brand">{formatGrade(area.grade)}</Badge></td>
                          <td>
                            {band?.key === 'SENIOR_SCHOOL' ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                {renderPathwayBadge(area)}
                                <span className="text-xs text-slate-400">{pathway ? 'Pathway' : 'All learners'}</span>
                              </div>
                            ) : (
                              <span className="text-xs font-medium text-slate-500">
                                {band ? band.label : 'Custom grade'}
                              </span>
                            )}
                          </td>
                          <td className="text-slate-600">{areaStrandCount(area)}</td>
                          <td className="text-slate-600">{areaSubStrandCount(area)}</td>
                          <td className="text-right">{renderActions(area)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 md:hidden">
                {filteredAreas.map((area) => {
                  const band = areaBand(area)
                  return (
                    <div
                      key={area.id}
                      className="rounded-xl border border-surface-200 p-4 transition-colors hover:border-brand-200 hover:bg-brand-50/20"
                      onClick={() => openManage(area)}
                    >
                      <div className="flex items-start gap-3">
                        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                          band ? BAND_STYLES[band.key].icon : 'bg-brand-50 text-brand-600'
                        }`}>
                          <BookOpen className="h-5 w-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-slate-800">{area.name}</p>
                          <p className="text-xs text-slate-500">
                            {formatGrade(area.grade)}{band ? ` · ${band.label}` : ''}
                          </p>
                        </div>
                        {renderActions(area)}
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2 pl-[3.25rem]">
                        {renderPathwayBadge(area)}
                        <Badge variant="gray">{areaStrandCount(area)} strands</Badge>
                        <Badge variant="gray">{areaSubStrandCount(area)} sub-strands</Badge>
                      </div>
                    </div>
                  )
                })}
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
            label={selectedFormBand ? `${selectedFormBand.label} ${selectedFormBand.areaLabel.replace(/s$/, '')} Name` : 'Learning Area Name'}
            value={areaForm.name}
            onChange={(event) => setAreaForm({ ...areaForm, name: event.target.value })}
            required
            placeholder={selectedFormBand?.key === 'PRE_PRIMARY' ? 'e.g. Language Activities' : 'e.g. Environmental Activities'}
            hint="Use the official CBC name so markbooks, competencies and report cards align with KNEC."
          />
          <Select
            label="Grade"
            value={areaForm.grade}
            onChange={(event) => {
              const grade = event.target.value
              setAreaForm({
                ...areaForm,
                grade,
                pathway: isSeniorGrade(grade) ? areaForm.pathway : '',
              })
            }}
            required
            placeholder="Select grade"
            options={formGradeOptions}
            hint="The band and Senior School pathway options adapt to the grade you choose."
          />
          {selectedFormBand && (
            <div className="rounded-xl border border-surface-200 bg-surface-50 px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="brand">{selectedFormBand.label}</Badge>
                <span className="text-xs font-medium text-slate-600">
                  {selectedFormBand.gradeLabel} · {selectedFormBand.areaLabel}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">{selectedFormBand.description}</p>
            </div>
          )}
          {isSeniorGrade(areaForm.grade) && (
            <Select
              label="Senior Pathway"
              value={areaForm.pathway}
              onChange={(event) => setAreaForm({ ...areaForm, pathway: event.target.value })}
              placeholder="Core (all Senior School learners)"
              options={SENIOR_PATHWAYS.map((pathway) => ({
                value: pathway.key,
                label: `${pathway.label} · ${pathway.fullLabel}`,
              }))}
              hint="Core subjects appear for every Senior School learner. Pathway subjects appear only for classes on that pathway."
            />
          )}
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
        title={manageArea ? `${manageArea.name} · ${formatGrade(manageArea.grade)}` : 'Manage Strands'}
        size="lg"
        actions={[
          <Button key="close" variant="secondary" onClick={closeManage} disabled={savingStrand || deletingTarget}>
            Close
          </Button>,
        ]}
      >
        {manageArea && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              {manageBand && <Badge variant="brand">{manageBand.label}</Badge>}
              {renderPathwayBadge(manageArea)}
              {manageBand && (
                <span className="text-xs text-slate-500">
                  {manageBand.gradeLabel} · {manageBand.areaLabel}
                </span>
              )}
            </div>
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
        isOpen={syncConfirmOpen}
        onClose={() => { if (!syncing) setSyncConfirmOpen(false) }}
        onConfirm={handleSyncCatalog}
        loading={syncing}
        title="Sync CBC Catalog"
        confirmLabel="Sync Catalog"
        loadingLabel="Syncing…"
        message="This adds any missing official CBC activity areas, learning areas, strands and sub-strands for PP1 to Grade 12, including Senior School pathways. Existing areas, custom edits and assessment records are preserved."
      />

      <ConfirmModal
        isOpen={Boolean(deleteAreaTarget)}
        onClose={() => { if (!deletingArea) setDeleteAreaTarget(null) }}
        onConfirm={handleDeleteArea}
        loading={deletingArea}
        title="Delete Learning Area"
        confirmLabel="Delete Learning Area"
        message={`Delete "${deleteAreaTarget?.name ?? ''}" (${formatGrade(deleteAreaTarget?.grade)}) and its strands? Learning areas already used by assessments or competencies cannot be deleted.`}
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
