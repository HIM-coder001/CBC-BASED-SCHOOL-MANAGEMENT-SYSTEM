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
} from '../components/directory'
import { learnerProfileAPI, studentAPI, apiErrorMessage } from '../api'
import { useAuthStore } from '../store'
import { useActivePeriod } from '../utils/useActivePeriod'
import { notifySuccess, notifyError } from '../utils/toast'
import { Users, Plus, Edit2, Trash2, Eye } from 'lucide-react'

const PROFILE_CATEGORIES = [
  { value: 'COMMUNICATION', label: 'Communication' },
  { value: 'CRITICAL_THINKING', label: 'Critical Thinking' },
  { value: 'CREATIVITY', label: 'Creativity' },
  { value: 'CITIZENSHIP', label: 'Citizenship' },
  { value: 'DIGITAL_LITERACY', label: 'Digital Literacy' },
  { value: 'SELF_MANAGEMENT', label: 'Self Management' },
]

const PROFILE_LEVELS = [
  { value: 'BEGINNING', label: 'Beginning' },
  { value: 'DEVELOPING', label: 'Developing' },
  { value: 'PROFICIENT', label: 'Proficient' },
  { value: 'ADVANCED', label: 'Advanced' },
  { value: 'MASTERED', label: 'Mastered' },
]

const CATEGORY_LABEL = Object.fromEntries(PROFILE_CATEGORIES.map(item => [item.value, item.label]))
const LEVEL_LABEL = Object.fromEntries(PROFILE_LEVELS.map(item => [item.value, item.label]))
const LEVEL_BADGE = {
  BEGINNING: 'warning',
  DEVELOPING: 'warning',
  PROFICIENT: 'brand',
  ADVANCED: 'info',
  MASTERED: 'success',
}

const EMPTY_FORM = {
  studentId: '',
  term: '',
  year: '',
  category: '',
  level: 'DEVELOPING',
  comments: '',
}
const TERM_OPTIONS = [
  { value: '1', label: 'Term 1' },
  { value: '2', label: 'Term 2' },
  { value: '3', label: 'Term 3' },
]
const PAGE_SIZE = 12
const ICON_ACTION = 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors'

export default function LearnerProfiles() {
  const { user } = useAuthStore()
  const canEdit = ['ADMIN', 'TEACHER'].includes(user?.role)
  const isStudent = user?.role === 'STUDENT'
  const { period } = useActivePeriod(canEdit)

  const [profiles, setProfiles] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [filterStudentId, setFilterStudentId] = useState('')
  const [filterStudentLabel, setFilterStudentLabel] = useState('')
  const [filterTerm, setFilterTerm] = useState('')
  const [filterYear, setFilterYear] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [levelFilter, setLevelFilter] = useState('')
  const [page, setPage] = useState(1)

  const [showModal, setShowModal] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [editingStudentName, setEditingStudentName] = useState('')
  const [saving, setSaving] = useState(false)
  const [modalError, setModalError] = useState('')
  const [form, setForm] = useState(EMPTY_FORM)
  const [detailProfile, setDetailProfile] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const fetchProfiles = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = {}
      if (filterStudentId) params.studentId = filterStudentId
      if (filterTerm) params.term = filterTerm
      if (filterYear) params.year = filterYear
      if (isStudent) {
        const { data: meRes } = await studentAPI.getMe()
        const me = meRes?.data
        if (me?.id) params.studentId = me.id
      }
      const { data } = await learnerProfileAPI.getAll(params)
      const payload = data.data
      setProfiles(Array.isArray(payload) ? payload : (payload?.profiles ?? []))
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to load learner profiles.'))
    } finally {
      setLoading(false)
    }
  }, [filterStudentId, filterTerm, filterYear, isStudent])

  useEffect(() => { fetchProfiles() }, [fetchProfiles])

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [search])

  const yearOptions = useMemo(() => {
    const current = new Date().getFullYear()
    const years = new Set([
      String(current),
      String(current - 1),
      String(current - 2),
      String(current - 3),
    ])
    if (period?.year) years.add(String(period.year))
    for (const profile of profiles) {
      if (profile.year) years.add(String(profile.year))
    }
    if (filterYear) years.add(String(filterYear))
    return [...years]
      .sort((a, b) => b.localeCompare(a))
      .map(year => ({ value: year, label: year }))
  }, [profiles, period, filterYear])

  const filtered = useMemo(() => {
    const q = debouncedSearch.toLowerCase()
    return profiles.filter(profile => {
      if (categoryFilter && profile.category !== categoryFilter) return false
      if (levelFilter && profile.level !== levelFilter) return false
      if (!q) return true
      const haystack = [
        profile.student?.fullName,
        profile.comments,
        CATEGORY_LABEL[profile.category],
        profile.category,
        profile.term ? `term ${profile.term}` : '',
        profile.year,
      ].filter(Boolean).join(' ').toLowerCase()
      return haystack.includes(q)
    })
  }, [profiles, debouncedSearch, categoryFilter, levelFilter])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  const visible = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const hasFilters = Boolean(search.trim() || filterStudentId || filterTerm || filterYear || categoryFilter || levelFilter)

  const activeFilters = []
  if (search.trim()) {
    activeFilters.push({
      key: 'search',
      label: `Search: "${search.trim()}"`,
      onRemove: () => { setSearch(''); setPage(1) },
    })
  }
  if (filterStudentId) {
    activeFilters.push({
      key: 'student',
      label: `Learner: ${filterStudentLabel || `#${filterStudentId}`}`,
      onRemove: () => { setFilterStudentId(''); setFilterStudentLabel(''); setPage(1) },
    })
  }
  if (filterTerm) {
    activeFilters.push({
      key: 'term',
      label: `Term ${filterTerm}`,
      onRemove: () => { setFilterTerm(''); setPage(1) },
    })
  }
  if (filterYear) {
    activeFilters.push({
      key: 'year',
      label: `Year ${filterYear}`,
      onRemove: () => { setFilterYear(''); setPage(1) },
    })
  }
  if (categoryFilter) {
    activeFilters.push({
      key: 'category',
      label: `Category: ${CATEGORY_LABEL[categoryFilter] ?? categoryFilter}`,
      onRemove: () => { setCategoryFilter(''); setPage(1) },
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
    setFilterStudentId('')
    setFilterStudentLabel('')
    setFilterTerm('')
    setFilterYear('')
    setCategoryFilter('')
    setLevelFilter('')
    setPage(1)
  }

  const openModal = (profile = null) => {
    setModalError('')
    if (profile) {
      setEditingId(profile.id)
      setEditingStudentName(profile.student?.fullName ?? '')
      setForm({
        studentId: profile.studentId != null ? String(profile.studentId) : '',
        term: String(profile.term ?? ''),
        year: String(profile.year ?? ''),
        category: profile.category,
        level: profile.level,
        comments: profile.comments || '',
      })
    } else {
      setEditingId(null)
      setEditingStudentName('')
      setForm({
        ...EMPTY_FORM,
        term: period?.term ? String(period.term) : '',
        year: period?.year ? String(period.year) : String(new Date().getFullYear()),
      })
    }
    setShowModal(true)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setModalError('')
    if (!editingId && !form.studentId) {
      setModalError('Select a learner.')
      return
    }
    if (!form.term || !String(form.year).trim() || !form.category || !form.level) {
      setModalError('Learner, term, year, category, and level are required.')
      return
    }
    if (!/^\d{4}$/.test(String(form.year).trim())) {
      setModalError('Year must be a four-digit year, e.g. 2026.')
      return
    }
    setSaving(true)
    try {
      const payload = {
        term: String(form.term).trim(),
        year: String(form.year).trim(),
        category: form.category,
        level: form.level,
        comments: form.comments.trim(),
      }
      if (editingId) await learnerProfileAPI.update(editingId, payload)
      else await learnerProfileAPI.create({ ...payload, studentId: Number(form.studentId) })
      setShowModal(false)
      notifySuccess(editingId ? 'Learner profile updated successfully.' : 'Learner profile recorded successfully.')
      await fetchProfiles()
    } catch (err) {
      setModalError(apiErrorMessage(err, 'Failed to save learner profile.'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await learnerProfileAPI.delete(deleteTarget.id)
      if (detailProfile?.id === deleteTarget.id) setDetailProfile(null)
      setDeleteTarget(null)
      notifySuccess('Learner profile deleted successfully.')
      await fetchProfiles()
    } catch (err) {
      setDeleteTarget(null)
      notifyError(apiErrorMessage(err, 'Failed to delete learner profile.'))
    } finally {
      setDeleting(false)
    }
  }

  const renderActions = (profile) => (
    <div className="flex items-center justify-end gap-1" onClick={event => event.stopPropagation()}>
      <button
        type="button"
        onClick={() => setDetailProfile(profile)}
        className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
        aria-label={`View ${CATEGORY_LABEL[profile.category] ?? profile.category} profile for ${profile.student?.fullName ?? 'learner'}`}
        title="View profile entry"
      >
        <Eye className="h-4 w-4" />
      </button>
      {canEdit && (
        <>
          <button
            type="button"
            onClick={() => openModal(profile)}
            className={`${ICON_ACTION} hover:bg-brand-50 hover:text-brand-600`}
            aria-label={`Edit ${CATEGORY_LABEL[profile.category] ?? profile.category} profile for ${profile.student?.fullName ?? 'learner'}`}
            title="Edit profile entry"
          >
            <Edit2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setDeleteTarget(profile)}
            className={`${ICON_ACTION} hover:bg-red-50 hover:text-red-600`}
            aria-label={`Delete ${CATEGORY_LABEL[profile.category] ?? profile.category} profile for ${profile.student?.fullName ?? 'learner'}`}
            title="Delete profile entry"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </>
      )}
    </div>
  )

  return (
    <Layout>
      <div className="space-y-6">
        <PageHeader
          title="Learner Profiles"
          subtitle={`${profiles.length} ${profiles.length === 1 ? 'entry' : 'entries'} · CBC dispositions and learner traits`}
          actions={canEdit && <Button onClick={() => openModal()}><Plus className="h-4 w-4" />Add Profile</Button>}
        />

        <ErrorBanner onClose={() => setError('')}>{error}</ErrorBanner>

        <Card>
          <div className="mb-5 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <DirectorySearch
                value={search}
                onChange={setSearch}
                placeholder="Search learner, category or comments…"
                className=""
              />
              {canEdit && (
                <StudentPicker
                  value={filterStudentId}
                  onChange={(value, student) => {
                    setFilterStudentId(value)
                    setFilterStudentLabel(student?.fullName ?? '')
                    setPage(1)
                  }}
                  placeholder="All learners"
                />
              )}
              <Select
                aria-label="Filter by term"
                value={filterTerm}
                placeholder="All terms"
                onChange={event => { setFilterTerm(event.target.value); setPage(1) }}
                options={TERM_OPTIONS}
              />
              <Select
                aria-label="Filter by year"
                value={filterYear}
                placeholder="All years"
                onChange={event => { setFilterYear(event.target.value); setPage(1) }}
                options={yearOptions}
              />
              <Select
                aria-label="Filter by category"
                value={categoryFilter}
                placeholder="All categories"
                onChange={event => { setCategoryFilter(event.target.value); setPage(1) }}
                options={PROFILE_CATEGORIES}
              />
              <Select
                aria-label="Filter by level"
                value={levelFilter}
                placeholder="All levels"
                onChange={event => { setLevelFilter(event.target.value); setPage(1) }}
                options={PROFILE_LEVELS}
              />
            </div>
            <ActiveFilters filters={activeFilters} onClearAll={hasFilters ? clearFilters : undefined} />
          </div>

          {loading ? (
            <SkeletonTable rows={5} cols={6} />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Users}
              title={hasFilters ? 'No learner profiles match your filters' : 'No learner profile data'}
              description={hasFilters
                ? 'Try adjusting or clearing your filters.'
                : canEdit
                  ? 'Add learner profile entries to track CBC dispositions and learner traits.'
                  : 'No learner profiles have been recorded yet.'}
              action={hasFilters
                ? <Button variant="secondary" onClick={clearFilters}>Clear filters</Button>
                : canEdit && <Button onClick={() => openModal()}><Plus className="h-4 w-4" />Add Profile</Button>}
            />
          ) : (
            <>
              <div className="table-wrapper hidden md:block">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Category</th>
                      <th>Level</th>
                      <th>Learner</th>
                      <th>Period</th>
                      <th>Comments</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map(profile => (
                      <tr key={profile.id} className="cursor-pointer" onClick={() => setDetailProfile(profile)}>
                        <td className="font-medium text-slate-800">
                          {CATEGORY_LABEL[profile.category] ?? profile.category}
                        </td>
                        <td>
                          <Badge variant={LEVEL_BADGE[profile.level] ?? 'gray'}>
                            {LEVEL_LABEL[profile.level] ?? profile.level}
                          </Badge>
                        </td>
                        <td className="text-slate-600">{profile.student?.fullName ?? `#${profile.studentId}`}</td>
                        <td className="whitespace-nowrap text-slate-500">Term {profile.term} · {profile.year}</td>
                        <td className="max-w-[240px]">
                          <p className="truncate text-slate-500">{profile.comments || <span className="italic text-slate-300">—</span>}</p>
                        </td>
                        <td className="text-right">{renderActions(profile)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 md:hidden">
                {visible.map(profile => (
                  <div
                    key={profile.id}
                    className="cursor-pointer rounded-xl border border-surface-200 p-4 transition-colors hover:border-brand-200 hover:bg-brand-50/20"
                    onClick={() => setDetailProfile(profile)}
                  >
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                        <Users className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-slate-800">
                          {CATEGORY_LABEL[profile.category] ?? profile.category}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {profile.student?.fullName ?? `#${profile.studentId}`} · Term {profile.term} {profile.year}
                        </p>
                      </div>
                      {renderActions(profile)}
                    </div>
                    <div className="mt-3 flex items-start gap-2 pl-[3.25rem]">
                      <Badge variant={LEVEL_BADGE[profile.level] ?? 'gray'}>
                        {LEVEL_LABEL[profile.level] ?? profile.level}
                      </Badge>
                      {profile.comments && (
                        <p className="line-clamp-2 flex-1 text-xs text-slate-500">{profile.comments}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <Pagination
                totalItems={filtered.length}
                currentPage={page}
                pageSize={PAGE_SIZE}
                onPageChange={setPage}
                summary={`${profiles.length} total`}
              />
            </>
          )}
        </Card>
      </div>

      <DetailDrawer
        open={Boolean(detailProfile)}
        onClose={() => setDetailProfile(null)}
        title={detailProfile ? (CATEGORY_LABEL[detailProfile.category] ?? detailProfile.category) : ''}
        subtitle={detailProfile
          ? `${detailProfile.student?.fullName ?? `Learner #${detailProfile.studentId}`} · Term ${detailProfile.term} ${detailProfile.year}`
          : ''}
        leading={(
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <Users className="h-5 w-5" />
          </span>
        )}
        footer={detailProfile && (
          <>
            <Button variant="secondary" onClick={() => setDetailProfile(null)}>Close</Button>
            {canEdit && (
              <Button onClick={() => { const profile = detailProfile; setDetailProfile(null); openModal(profile) }}>
                <Edit2 className="h-4 w-4" />Edit Profile
              </Button>
            )}
          </>
        )}
      >
        {detailProfile && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={LEVEL_BADGE[detailProfile.level] ?? 'gray'}>
                {LEVEL_LABEL[detailProfile.level] ?? detailProfile.level}
              </Badge>
              <Badge variant="gray">Term {detailProfile.term}</Badge>
              <Badge variant="gray">{detailProfile.year}</Badge>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <InfoField label="Learner">{detailProfile.student?.fullName ?? `#${detailProfile.studentId}`}</InfoField>
              <InfoField label="Category">{CATEGORY_LABEL[detailProfile.category] ?? detailProfile.category}</InfoField>
              <InfoField label="Term">Term {detailProfile.term}</InfoField>
              <InfoField label="Year">{detailProfile.year}</InfoField>
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Comments</p>
              {detailProfile.comments ? (
                <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-700">{detailProfile.comments}</p>
              ) : (
                <p className="mt-1 text-sm italic text-slate-400">No comments recorded.</p>
              )}
            </div>
          </>
        )}
      </DetailDrawer>

      <Modal
        isOpen={showModal}
        onClose={() => { if (!saving) setShowModal(false) }}
        title={editingId ? 'Edit Learner Profile' : 'Add Learner Profile'}
        size="lg"
        actions={[
          <Button key="c" variant="secondary" onClick={() => setShowModal(false)} disabled={saving}>Cancel</Button>,
          <Button key="s" type="submit" form="profile-form" disabled={saving}>
            {saving ? 'Saving…' : editingId ? 'Update Profile' : 'Add Profile'}
          </Button>,
        ]}
      >
        {modalError && <div className="mb-4"><ErrorBanner onClose={() => setModalError('')}>{modalError}</ErrorBanner></div>}
        <form id="profile-form" onSubmit={handleSubmit} className="space-y-4">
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
              onChange={value => { setForm(prev => ({ ...prev, studentId: value })); if (modalError) setModalError('') }}
            />
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Category"
              value={form.category}
              onChange={event => setForm({ ...form, category: event.target.value })}
              options={PROFILE_CATEGORIES}
              placeholder="Select category"
              required
            />
            <Select
              label="Level"
              value={form.level}
              onChange={event => setForm({ ...form, level: event.target.value })}
              options={PROFILE_LEVELS}
              placeholder="Select level"
              required
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Term"
              value={form.term}
              onChange={event => setForm({ ...form, term: event.target.value })}
              options={TERM_OPTIONS}
              placeholder="Select term"
              required
            />
            <Input
              label="Year"
              type="number"
              min="2000"
              max="2100"
              step="1"
              value={form.year}
              onChange={event => setForm({ ...form, year: event.target.value })}
              required
              placeholder={period?.year ? String(period.year) : 'e.g. 2026'}
            />
          </div>
          <TextArea
            label="Comments (optional)"
            rows={4}
            value={form.comments}
            onChange={event => setForm({ ...form, comments: event.target.value })}
            placeholder="Describe the learner's strengths or areas for development…"
          />
        </form>
      </Modal>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => { if (!deleting) setDeleteTarget(null) }}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Profile Entry"
        confirmLabel="Delete Profile"
        message={`Delete the ${deleteTarget ? (CATEGORY_LABEL[deleteTarget.category] ?? deleteTarget.category) : ''} profile entry for ${deleteTarget?.student?.fullName ?? 'this learner'}? This cannot be undone.`}
      />
    </Layout>
  )
}
