import { useEffect, useMemo, useState } from 'react'
import { Badge, Button, Input, Modal, Select } from './ui'
import { exportAPI, reportCardAPI, apiErrorMessage } from '../api'
import { notifySuccess } from '../utils/toast'
import { gradeSelectLabel, pathwayLabel } from '../utils/cbc'
import { Check, Download, FileText, Users } from 'lucide-react'

const classOptionLabel = (cls) => `${cls.name}${cls.pathway ? ` · ${pathwayLabel(cls.pathway)}` : ''}`

const STATUS_BADGE = {
  READY: { label: 'Ready', variant: 'success' },
  PARTIAL: { label: 'Partial', variant: 'warning' },
  NO_MARKS: { label: 'No marks', variant: 'danger' },
}

const safeFilenamePart = (value, fallback = 'item') =>
  String(value ?? '')
    .replace(/[^a-z0-9._-]+/gi, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '') || fallback

const saveBlob = (data, filename, type) => {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

function MetricTile({ label, value, tone = 'text-slate-700' }) {
  return (
    <div className="rounded-xl border border-surface-200 bg-white px-3 py-2">
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</p>
      <p className={`text-lg font-bold ${tone}`}>{value ?? 0}</p>
    </div>
  )
}

export default function BulkReportCardsModal({
  onClose,
  classes = [],
  uniqueGrades = [],
  period = {},
  onGenerated,
}) {
  const [form, setForm] = useState({
    grade: '',
    classId: '',
    term: period.term ?? '',
    year: period.year ?? '',
  })
  const [preview, setPreview] = useState(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const [previewReloadKey, setPreviewReloadKey] = useState(0)
  const [selectedIds, setSelectedIds] = useState([])
  const [regenerateExisting, setRegenerateExisting] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [result, setResult] = useState(null)
  const [modalError, setModalError] = useState('')

  const bulkClasses = useMemo(
    () => (form.grade ? classes.filter((cls) => cls.grade === form.grade) : classes),
    [classes, form.grade]
  )

  const yearValue = String(form.year ?? '').trim()
  const hasScope = Boolean(form.classId && form.term && /^\d{4}$/.test(yearValue))

  useEffect(() => {
    setResult(null)
    setModalError('')
    if (!form.classId || !form.term || !/^\d{4}$/.test(yearValue)) {
      setPreview(null)
      setPreviewError('')
      setPreviewLoading(false)
      setSelectedIds([])
      return undefined
    }

    let cancelled = false
    setPreviewLoading(true)
    setPreviewError('')
    reportCardAPI
      .bulkPreview({ classId: Number(form.classId), term: form.term, year: yearValue })
      .then(({ data }) => {
        if (cancelled) return
        const nextPreview = data.data
        setPreview(nextPreview)
        setSelectedIds(
          (nextPreview.learners ?? [])
            .filter((learner) => learner.status !== 'NO_MARKS' && !learner.hasReport)
            .map((learner) => learner.id)
        )
      })
      .catch((err) => {
        if (cancelled) return
        setPreview(null)
        setSelectedIds([])
        setPreviewError(apiErrorMessage(err, 'Failed to preview this class.'))
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [form.classId, form.term, yearValue, previewReloadKey])

  const previewLearners = preview?.learners ?? []
  const selectableLearners = previewLearners.filter(
    (learner) => learner.status !== 'NO_MARKS' && (!learner.hasReport || regenerateExisting)
  )
  const selectableIdSet = new Set(selectableLearners.map((learner) => learner.id))
  const selectedEligibleIds = selectedIds.filter((id) => selectableIdSet.has(id))
  const selectedCount = selectedEligibleIds.length
  const allSelectableSelected =
    selectableLearners.length > 0 && selectedCount === selectableLearners.length

  const resetPreviewState = () => {
    setPreview(null)
    setSelectedIds([])
    setResult(null)
    setModalError('')
    setPreviewError('')
    setRegenerateExisting(false)
  }

  const handleGradeChange = (value) => {
    resetPreviewState()
    setForm((prev) => ({ ...prev, grade: value, classId: '' }))
  }

  const handleClassChange = (value) => {
    resetPreviewState()
    setForm((prev) => ({ ...prev, classId: value }))
  }

  const handleTermChange = (value) => {
    resetPreviewState()
    setForm((prev) => ({ ...prev, term: value }))
  }

  const handleYearChange = (value) => {
    resetPreviewState()
    setForm((prev) => ({ ...prev, year: value }))
  }

  const handleToggleRegenerate = (checked) => {
    setRegenerateExisting(checked)
    setResult(null)
    setModalError('')
    if (preview) {
      setSelectedIds(
        (preview.learners ?? [])
          .filter((learner) => learner.status !== 'NO_MARKS' && (checked || !learner.hasReport))
          .map((learner) => learner.id)
      )
    }
  }

  const toggleLearner = (id) => {
    if (!selectableIdSet.has(id)) return
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((value) => value !== id) : [...prev, id]
    )
  }

  const toggleAll = () => {
    if (allSelectableSelected) {
      setSelectedIds([])
    } else {
      setSelectedIds(selectableLearners.map((learner) => learner.id))
    }
  }

  const canGenerate = Boolean(preview) && selectedCount > 0 && !previewLoading && !generating
  const generateLabel = generating
    ? 'Generating…'
    : selectedCount > 0
    ? `Generate ${selectedCount} Report Card${selectedCount === 1 ? '' : 's'}`
    : 'Generate Report Cards'

  const handleGenerate = async () => {
    if (!preview || selectedCount === 0) return
    setGenerating(true)
    setModalError('')
    try {
      const { data } = await reportCardAPI.bulkGenerate({
        classId: Number(preview.class.id),
        term: preview.term,
        year: preview.year,
        studentIds: selectedEligibleIds,
        regenerateExisting,
      })
      const payload = data.data
      setResult(payload)
      const totalGenerated = payload.created + payload.refreshed
      notifySuccess(
        totalGenerated > 0
          ? `Generated ${totalGenerated} report card${totalGenerated === 1 ? '' : 's'}.`
          : 'No new report cards were generated.'
      )
      onGenerated?.()
    } catch (err) {
      setModalError(apiErrorMessage(err, 'Failed to generate class report cards.'))
    } finally {
      setGenerating(false)
    }
  }

  const handleDownloadZip = async () => {
    if (!result?.class) return
    setDownloading(true)
    setModalError('')
    try {
      const res = await exportAPI.classReportCardsZip({
        classId: result.class.id,
        term: result.term,
        year: result.year,
      })
      const safeClass = safeFilenamePart(result.class.name, `class-${result.class.id}`)
      saveBlob(
        res.data,
        `report-cards-${safeClass}-term-${result.term}-${result.year}.zip`,
        'application/zip'
      )
      notifySuccess('Class report cards ZIP downloaded.')
    } catch (err) {
      setModalError(apiErrorMessage(err, 'Failed to download the class ZIP.'))
    } finally {
      setDownloading(false)
    }
  }

  const handleClose = () => {
    if (!generating && !downloading) onClose()
  }

  const hasDownloadable = result
    ? result.created + result.refreshed + result.skippedExisting > 0
    : false

  const actions = result
    ? [
        <Button key="close" variant="secondary" onClick={handleClose} disabled={downloading}>
          Close
        </Button>,
        <Button key="zip" onClick={handleDownloadZip} disabled={downloading || !hasDownloadable}>
          <Download className="w-4 h-4" />
          {downloading ? 'Preparing ZIP…' : 'Download ZIP'}
        </Button>,
      ]
    : [
        <Button key="cancel" variant="secondary" onClick={handleClose} disabled={generating}>
          Cancel
        </Button>,
        <Button key="generate" onClick={handleGenerate} disabled={!canGenerate}>
          {generateLabel}
        </Button>,
      ]

  return (
    <Modal
      isOpen
      onClose={handleClose}
      title="Generate Class Report Cards"
      size="lg"
      actions={actions}
    >
      {modalError && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span className="flex-1">{modalError}</span>
          <button
            type="button"
            onClick={() => setModalError('')}
            className="shrink-0 opacity-60 hover:opacity-100"
          >
            ✕
          </button>
        </div>
      )}

      {result ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
              <Check className="w-4 h-4" />
              Report cards generated for {result.class?.name ?? 'this class'}
            </div>
            <p className="mt-1 text-xs text-emerald-700">
              {[
                result.class?.grade ? gradeSelectLabel(result.class.grade) : null,
                result.class?.pathway ? pathwayLabel(result.class.pathway) : null,
                `Term ${result.term}`,
                result.year,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <MetricTile label="Created" value={result.created} tone="text-emerald-700" />
            <MetricTile label="Refreshed" value={result.refreshed} tone="text-brand-700" />
            <MetricTile
              label="Skipped existing"
              value={result.skippedExisting}
              tone="text-slate-600"
            />
            <MetricTile label="No marks" value={result.skippedNoMarks} tone="text-amber-700" />
          </div>

          {result.failed?.length > 0 && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <p className="font-semibold">
                Could not generate {result.failed.length} report card
                {result.failed.length === 1 ? '' : 's'}
              </p>
              <ul className="mt-1 list-disc pl-5 space-y-0.5 text-xs">
                {result.failed.map((item) => (
                  <li key={item.studentId}>
                    {item.fullName}: {item.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex items-start gap-2 rounded-xl border border-surface-200 bg-surface-50 px-3 py-3 text-xs text-slate-500">
            <FileText className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
            <p>
              The ZIP contains one PDF per learner with a report card for this class and term,
              including existing report cards that were skipped.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-700">
            Pick a class and term to preview learners first. Only learners with marks are
            generated; existing report cards are skipped unless you refresh them.
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Grade"
              value={form.grade}
              onChange={(e) => handleGradeChange(e.target.value)}
              options={uniqueGrades.map((grade) => ({
                value: grade,
                label: gradeSelectLabel(grade),
              }))}
              placeholder="All grades"
            />
            <Select
              label="Class"
              required
              value={form.classId}
              onChange={(e) => handleClassChange(e.target.value)}
              options={bulkClasses.map((cls) => ({ value: cls.id, label: classOptionLabel(cls) }))}
              placeholder={bulkClasses.length === 0 ? 'No classes available' : 'Select class'}
            />
            <Select
              label="Term"
              required
              value={form.term}
              onChange={(e) => handleTermChange(e.target.value)}
              options={[
                { value: '1', label: 'Term 1' },
                { value: '2', label: 'Term 2' },
                { value: '3', label: 'Term 3' },
              ]}
              placeholder="Select term"
            />
            <Input
              label="Year"
              required
              type="number"
              min="2020"
              max="2030"
              value={form.year}
              onChange={(e) => handleYearChange(e.target.value)}
              placeholder={period.year ? String(period.year) : 'e.g. 2026'}
            />
          </div>

          {!hasScope ? (
            <p className="text-center text-sm text-slate-400 py-4">
              Choose a class, term, and four-digit year to preview the class roster.
            </p>
          ) : previewLoading ? (
            <p className="text-center text-sm text-slate-400 py-6">Loading class roster…</p>
          ) : previewError ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 flex items-start gap-3 text-sm text-red-700">
              <span className="flex-1">{previewError}</span>
              <button
                type="button"
                onClick={() => {
                  setRegenerateExisting(false)
                  setPreviewReloadKey((key) => key + 1)
                }}
                className="font-semibold underline underline-offset-2 shrink-0"
              >
                Retry
              </button>
            </div>
          ) : preview ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-800">{preview.class?.name}</p>
                  <p className="text-xs text-slate-500">
                    {[
                      preview.class?.grade ? gradeSelectLabel(preview.class.grade) : null,
                      preview.class?.pathway ? pathwayLabel(preview.class.pathway) : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Class roster'}
                    {preview.totalAreas > 0
                      ? ` · ${preview.totalAreas} learning area${preview.totalAreas === 1 ? '' : 's'}`
                      : ''}
                  </p>
                </div>
                <Badge variant="info">
                  Term {preview.term} · {preview.year}
                </Badge>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <MetricTile label="Learners" value={preview.summary?.total} />
                <MetricTile label="Ready" value={preview.summary?.ready} tone="text-emerald-700" />
                <MetricTile label="Partial" value={preview.summary?.partial} tone="text-amber-700" />
                <MetricTile label="No marks" value={preview.summary?.noMarks} tone="text-red-700" />
                <MetricTile label="Existing" value={preview.summary?.existing} tone="text-brand-700" />
              </div>

              {preview.summary?.existing > 0 && (
                <label className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={regenerateExisting}
                    onChange={(e) => handleToggleRegenerate(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  />
                  <span>
                    <span className="block text-sm font-medium text-slate-800">
                      Refresh existing report card{preview.summary.existing === 1 ? '' : 's'} (
                      {preview.summary.existing})
                    </span>
                    <span className="block text-xs text-slate-500 mt-0.5">
                      Recomputes grades and auto-generated remarks. Manually written teacher and
                      principal remarks are preserved.
                    </span>
                  </span>
                </label>
              )}

              {previewLearners.length === 0 ? (
                <p className="rounded-xl border border-surface-200 px-4 py-6 text-center text-sm text-slate-400">
                  No learners are enrolled in this class.
                </p>
              ) : (
                <div className="border border-surface-200 rounded-xl overflow-hidden">
                  <div className="flex items-center justify-between gap-3 px-3 py-2.5 bg-surface-50 border-b border-surface-200">
                    <label
                      className={`flex items-center gap-2 text-sm font-medium text-slate-700 ${
                        selectableLearners.length === 0 ? 'opacity-60' : 'cursor-pointer'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={allSelectableSelected}
                        disabled={selectableLearners.length === 0}
                        onChange={toggleAll}
                        aria-label="Select all eligible learners"
                        className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                      />
                      <Users className="w-4 h-4 text-slate-400" />
                      Select all eligible ({selectableLearners.length})
                    </label>
                    <span className="text-xs text-slate-500 shrink-0">{selectedCount} selected</span>
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-surface-100">
                    {previewLearners.map((learner) => {
                      const canSelect =
                        learner.status !== 'NO_MARKS' &&
                        (!learner.hasReport || regenerateExisting)
                      const checked = selectedEligibleIds.includes(learner.id)
                      const status = STATUS_BADGE[learner.status] ?? {
                        label: learner.status,
                        variant: 'gray',
                      }
                      const totalAreas = learner.totalAreas || learner.assessedAreas
                      return (
                        <label
                          key={learner.id}
                          className={`flex items-center gap-3 px-3 py-2.5 transition-colors ${
                            canSelect
                              ? 'cursor-pointer hover:bg-surface-50'
                              : 'cursor-not-allowed bg-surface-50/60 opacity-70'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={!canSelect}
                            onChange={() => toggleLearner(learner.id)}
                            aria-label={`Select ${learner.fullName}`}
                            className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-slate-800 truncate">
                              {learner.fullName}
                            </p>
                            <p className="text-[11px] text-slate-400 truncate">
                              {learner.admissionNo}
                              {learner.status === 'NO_MARKS'
                                ? ' · No marks for this term'
                                : ` · ${learner.assessedAreas}/${totalAreas} learning area${
                                    totalAreas === 1 ? '' : 's'
                                  } assessed`}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                            <Badge variant={status.variant}>{status.label}</Badge>
                            {learner.hasReport && <Badge variant="brand">Existing</Badge>}
                          </div>
                        </label>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}
    </Modal>
  )
}
