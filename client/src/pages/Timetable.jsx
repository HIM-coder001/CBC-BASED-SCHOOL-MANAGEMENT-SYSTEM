import { useEffect, useState } from 'react'
import Layout from '../components/Layout'
import { Card, Button, Input, Select, PageHeader, Alert } from '../components/ui'
import { academicAPI, timetableAPI, classAPI, teacherAPI } from '../api'
import { useAuthStore } from '../store'

const DAYS = [
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
]

const formatTime = (minutes) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

const timeInMinutes = (time) => {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

const createDefaultPeriods = () => {
  const periods = []
  let time = 8 * 60
  for (let index = 1; index <= 8; index += 1) {
    periods.push({
      name: `Period ${index}`,
      startTime: formatTime(time),
      endTime: formatTime(time + 40),
      isBreak: false,
      orderIndex: periods.length + 1,
    })
    time += 40
    if (index === 2 || index === 5) {
      periods.push({
        name: index === 2 ? 'Morning break' : 'Lunch break',
        startTime: formatTime(time),
        endTime: formatTime(time + 20),
        isBreak: true,
        orderIndex: periods.length + 1,
      })
      time += 20
    }
  }
  return periods
}

const emptyRequirement = {
  classId: '',
  subjectId: '',
  assignedTeacherId: '',
  lessonsPerWeek: 5,
  maxLessonsPerDay: 2,
  requiresDoublePeriod: false,
}

export default function Timetable() {
  const { user } = useAuthStore()
  const isAdmin = user?.role === 'ADMIN'
  const [slots, setSlots] = useState([])
  const [subjects, setSubjects] = useState([])
  const [classes, setClasses] = useState([])
  const [teachers, setTeachers] = useState([])
  const [years, setYears] = useState([])
  const [rooms, setRooms] = useState([])
  const [filterClass, setFilterClass] = useState('')
  const [termId, setTermId] = useState('')
  const [settings, setSettings] = useState(null)
  const [workingDays, setWorkingDays] = useState([1, 2, 3, 4, 5])
  const [maxPeriodsPerDay, setMaxPeriodsPerDay] = useState(8)
  const [periods, setPeriods] = useState(createDefaultPeriods)
  const [requirements, setRequirements] = useState([])
  const [requirementForm, setRequirementForm] = useState(emptyRequirement)
  const [teacherId, setTeacherId] = useState('')
  const [teacherSubjectIds, setTeacherSubjectIds] = useState([])
  const [availability, setAvailability] = useState([])
  const [availabilityForm, setAvailabilityForm] = useState({ teacherId: '', day: 1, periodId: '', status: 'UNAVAILABLE' })
  const [teacherRules, setTeacherRules] = useState([])
  const [ruleForm, setRuleForm] = useState({ teacherId: '', maxPeriodsPerDay: '', maxPeriodsPerWeek: '' })
  const [subjectForm, setSubjectForm] = useState({ name: '', grade: '' })
  const [roomForm, setRoomForm] = useState({ name: '', type: 'CLASSROOM' })
  const [form, setForm] = useState({ dayOfWeek: 1, period: 1, classId: '', teacherId: '', subjectId: '', room: '' })
  const [generatedEntries, setGeneratedEntries] = useState([])
  const [generationStatus, setGenerationStatus] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [versions, setVersions] = useState([])
  const [selectedVersionId, setSelectedVersionId] = useState('')
  const [activeVersion, setActiveVersion] = useState(null)
  const [compareVersionId, setCompareVersionId] = useState('')
  const [comparison, setComparison] = useState(null)
  const [templates, setTemplates] = useState([])
  const [templateName, setTemplateName] = useState('')
  const [substitutions, setSubstitutions] = useState([])
  const [substitutionForm, setSubstitutionForm] = useState({ entryId: '', substituteTeacherId: '', date: '', reason: '' })
  const [editingEntryId, setEditingEntryId] = useState('')
  const [entryEdit, setEntryEdit] = useState({ day: '', periodId: '', teacherId: '', roomId: '' })

  const load = async () => {
    if (!isAdmin) return
    try {
      const [slotResponse, subjectResponse, roomResponse] = await Promise.all([
        timetableAPI.get(filterClass ? { classId: filterClass } : {}),
        timetableAPI.getSubjects(),
        timetableAPI.getRooms(),
      ])
      const allClasses = []
      let classPage = 1
      let classRows
      do {
        const response = await classAPI.getAll({ page: classPage, limit: 200 })
        classRows = Array.isArray(response.data.data) ? response.data.data : []
        allClasses.push(...classRows)
        classPage += 1
      } while (classRows.length === 200)
      const allTeachers = []
      let teacherPage = 1
      let teacherTotal = 0
      do {
        const response = await teacherAPI.getAll({ page: teacherPage, limit: 200 })
        const pageData = response.data.data ?? {}
        const rows = pageData.teachers ?? (Array.isArray(pageData) ? pageData : [])
        teacherTotal = Number(pageData.total ?? rows.length)
        allTeachers.push(...rows)
        teacherPage += 1
      } while (allTeachers.length < teacherTotal)
      setSlots(Array.isArray(slotResponse.data.data) ? slotResponse.data.data : [])
      setSubjects(Array.isArray(subjectResponse.data.data) ? subjectResponse.data.data : [])
      setClasses(allClasses)
      setTeachers(allTeachers)
      setRooms(Array.isArray(roomResponse.data.data) ? roomResponse.data.data : [])
    } catch (err) {
      setError(err.response?.data?.message ?? 'Failed to load timetable data')
    }
  }

  useEffect(() => {
    load()
  }, [filterClass, isAdmin])

  useEffect(() => {
    if (!isAdmin) return
    academicAPI.getYears().then((response) => {
      const loadedYears = response.data.data ?? []
      setYears(loadedYears)
      const terms = loadedYears.flatMap((year) => year.terms ?? [])
      const defaultTerm = terms.find((term) => !term.isLocked) ?? terms[0]
      if (defaultTerm) setTermId(String(defaultTerm.id))
    }).catch((err) => setError(err.response?.data?.message ?? 'Failed to load academic terms'))
  }, [isAdmin])

  useEffect(() => {
    if (!isAdmin || !termId) return
    let active = true
    timetableAPI.getSettings({ termId }).then((response) => {
      if (!active) return
      const saved = response.data.data
      setSettings(saved)
      if (saved) {
        setWorkingDays((saved.workingDays ?? [1, 2, 3, 4, 5]).map(Number))
        setMaxPeriodsPerDay(saved.maxPeriodsPerDay ?? 8)
        setPeriods(saved.periods?.length ? saved.periods : createDefaultPeriods())
        setRequirements(saved.requirements ?? [])
        setAvailability(saved.teacherAvailability ?? [])
        setTeacherRules(saved.teacherRules ?? [])
      } else {
        setWorkingDays([1, 2, 3, 4, 5])
        setMaxPeriodsPerDay(8)
        setPeriods(createDefaultPeriods())
        setRequirements([])
        setAvailability([])
        setTeacherRules([])
      }
      setGeneratedEntries([])
      setGenerationStatus('')
    }).catch((err) => {
      if (active) setError(err.response?.data?.message ?? 'Failed to load timetable settings')
    })
    return () => { active = false }
  }, [termId, isAdmin])

  useEffect(() => {
    if (!user) return
    let active = true
    timetableAPI.getVersions(isAdmin && settings?.id ? { settingsId: settings.id } : undefined)
      .then((response) => {
        if (!active) return
        const loadedVersions = response.data.data ?? []
        setVersions(loadedVersions)
        setSelectedVersionId((currentId) => loadedVersions.some((version) => String(version.id) === currentId)
          ? currentId
          : String(loadedVersions[0]?.id ?? ''))
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.message ?? 'Failed to load timetable versions')
      })
    return () => { active = false }
  }, [user?.role, settings?.id])

  useEffect(() => {
    if (!selectedVersionId || !user) {
      setActiveVersion(null)
      setGeneratedEntries([])
      return
    }
    let active = true
    timetableAPI.getVersion(selectedVersionId).then((response) => {
      if (!active) return
      const version = response.data.data
      setActiveVersion(version)
      setGeneratedEntries(version.entries ?? [])
    }).catch((err) => {
      if (active) setError(err.response?.data?.message ?? 'Failed to load timetable version')
    })
    return () => { active = false }
  }, [selectedVersionId, user?.role])

  useEffect(() => {
    if (!isAdmin) return
    timetableAPI.getTemplates().then((response) => setTemplates(response.data.data ?? []))
      .catch((err) => setError(err.response?.data?.message ?? 'Failed to load timetable templates'))
  }, [isAdmin])

  useEffect(() => {
    if (!user) return
    timetableAPI.getSubstitutions().then((response) => setSubstitutions(response.data.data ?? []))
      .catch((err) => setError(err.response?.data?.message ?? 'Failed to load substitutions'))
  }, [user?.role])

  useEffect(() => {
    if (!teacherId) {
      setTeacherSubjectIds([])
      return
    }
    let active = true
    timetableAPI.getTeacherSubjects(teacherId).then((response) => {
      if (active) setTeacherSubjectIds((response.data.data ?? []).map(Number))
    }).catch((err) => {
      if (active) setError(err.response?.data?.message ?? 'Failed to load teacher qualifications')
    })
    return () => { active = false }
  }, [teacherId])

  const allTerms = years.flatMap((year) =>
    (year.terms ?? []).map((term) => ({ ...term, year: year.year })),
  )

  const saveSettings = async () => {
    setSaving(true)
    setError('')
    try {
      const response = await timetableAPI.saveSettings({
        termId: Number(termId),
        workingDays,
        maxPeriodsPerDay: Number(maxPeriodsPerDay),
        periods: periods.map((period, index) => ({ ...period, orderIndex: index + 1 })),
      })
      setSettings(response.data.data)
      setPeriods(response.data.data.periods ?? [])
      const periodIds = new Set((response.data.data.periods ?? []).map((period) => Number(period.id)))
      setAvailability((current) => current.filter((entry) => periodIds.has(Number(entry.periodId))))
      setGenerationStatus('Timetable settings saved.')
    } catch (err) {
      setError(err.response?.data?.message ?? 'Could not save timetable settings')
    } finally {
      setSaving(false)
    }
  }

  const addPeriod = () => {
    const lastPeriod = periods[periods.length - 1]
    const startMinutes = lastPeriod ? timeInMinutes(lastPeriod.endTime) : 8 * 60
    setPeriods([...periods, {
      name: `Period ${periods.filter((period) => !period.isBreak).length + 1}`,
      startTime: formatTime(startMinutes),
      endTime: formatTime(startMinutes + 40),
      isBreak: false,
      orderIndex: periods.length + 1,
    }])
  }

  const addRequirement = () => {
    if (!requirementForm.classId || !requirementForm.subjectId) {
      setError('Choose a class and subject for the weekly requirement')
      return
    }
    setRequirements([...requirements, {
      ...requirementForm,
      classId: Number(requirementForm.classId),
      subjectId: Number(requirementForm.subjectId),
      assignedTeacherId: requirementForm.assignedTeacherId ? Number(requirementForm.assignedTeacherId) : null,
      lessonsPerWeek: Number(requirementForm.lessonsPerWeek),
      maxLessonsPerDay: Number(requirementForm.maxLessonsPerDay),
    }])
    setRequirementForm(emptyRequirement)
  }

  const saveRequirements = async () => {
    if (!settings?.id) {
      setError('Save timetable settings before adding weekly requirements')
      return
    }
    setSaving(true)
    setError('')
    try {
      await timetableAPI.saveRequirements(settings.id, requirements)
      setGenerationStatus('Weekly subject requirements saved.')
    } catch (err) {
      setError(err.response?.data?.message ?? 'Could not save weekly requirements')
    } finally {
      setSaving(false)
    }
  }

  const saveTeacherSubjects = async () => {
    if (!teacherId) return
    setSaving(true)
    setError('')
    try {
      await timetableAPI.saveTeacherSubjects(Number(teacherId), teacherSubjectIds)
      setGenerationStatus('Teacher qualifications saved.')
    } catch (err) {
      setError(err.response?.data?.message ?? 'Could not save teacher qualifications')
    } finally {
      setSaving(false)
    }
  }

  const saveAvailability = async () => {
    if (!settings?.id) return
    setSaving(true)
    setError('')
    try {
      await timetableAPI.saveAvailability(settings.id, availability)
      setGenerationStatus('Teacher availability saved.')
    } catch (err) {
      setError(err.response?.data?.message ?? 'Could not save teacher availability')
    } finally {
      setSaving(false)
    }
  }

  const saveTeacherRules = async () => {
    if (!settings?.id) return
    setSaving(true)
    setError('')
    try {
      await timetableAPI.saveTeacherRules(settings.id, teacherRules)
      setGenerationStatus('Teacher workload limits saved.')
    } catch (err) {
      setError(err.response?.data?.message ?? 'Could not save teacher workload limits')
    } finally {
      setSaving(false)
    }
  }

  const addAvailability = () => {
    if (!availabilityForm.teacherId || !availabilityForm.periodId) {
      setError('Choose a teacher and period for the availability rule')
      return
    }
    const record = {
      ...availabilityForm,
      teacherId: Number(availabilityForm.teacherId),
      day: Number(availabilityForm.day),
      periodId: Number(availabilityForm.periodId),
    }
    setAvailability([
      ...availability.filter((item) =>
        !(Number(item.teacherId) === record.teacherId &&
          Number(item.day) === record.day &&
          Number(item.periodId) === record.periodId)
      ),
      record,
    ])
  }

  const addTeacherRule = () => {
    if (!ruleForm.teacherId) {
      setError('Choose a teacher before adding a workload limit')
      return
    }
    const record = {
      teacherId: Number(ruleForm.teacherId),
      maxPeriodsPerDay: ruleForm.maxPeriodsPerDay === '' ? null : Number(ruleForm.maxPeriodsPerDay),
      maxPeriodsPerWeek: ruleForm.maxPeriodsPerWeek === '' ? null : Number(ruleForm.maxPeriodsPerWeek),
    }
    setTeacherRules([
      ...teacherRules.filter((item) => Number(item.teacherId) !== record.teacherId),
      record,
    ])
  }

  const addSubject = async () => {
    setError('')
    try {
      await timetableAPI.createSubject(subjectForm)
      setSubjectForm({ name: '', grade: '' })
      await load()
      setGenerationStatus('Subject added.')
    } catch (err) {
      setError(err.response?.data?.message ?? 'Could not add subject')
    }
  }

  const addRoom = async () => {
    setError('')
    try {
      await timetableAPI.createRoom(roomForm)
      setRoomForm({ name: '', type: 'CLASSROOM' })
      await load()
      setGenerationStatus('Room added.')
    } catch (err) {
      setError(err.response?.data?.message ?? 'Could not add room')
    }
  }

  const generate = async () => {
    if (!settings?.id) {
      setError('Save timetable settings before generating')
      return
    }
    setSaving(true)
    setError('')
    setGeneratedEntries([])
    setGenerationStatus('Starting generation...')
    try {
      const response = await timetableAPI.generate({ settingsId: settings.id })
      const jobId = response.data.data.jobId
      for (let attempt = 0; attempt < 120; attempt += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 1500))
        const jobResponse = await timetableAPI.getGenerationJob(jobId)
        const job = jobResponse.data.data
        setGenerationStatus(`Generation ${job.status.toLowerCase()} (${job.progress}%)`)
        if (job.status === 'FAILED') {
          setError(job.error || job.result?.errors?.join(' ') || 'No conflict-free timetable could be generated')
          setGenerationStatus('Generation failed; no draft was saved.')
          return
        }
        if (job.status === 'COMPLETED') {
          setGeneratedEntries(job.version?.entries ?? [])
          if (job.version?.id) {
            await refreshVersions()
            setSelectedVersionId(String(job.version.id))
            const versionResponse = await timetableAPI.getVersion(job.version.id)
            setActiveVersion(versionResponse.data.data)
            setGeneratedEntries(versionResponse.data.data.entries ?? [])
          }
          setGenerationStatus(`Generated a conflict-free draft with ${job.result?.entryCount ?? 0} period assignments.`)
          return
        }
      }
      setError('Generation is still running. Check again shortly.')
    } catch (err) {
      setError(err.response?.data?.message ?? 'Could not generate timetable')
    } finally {
      setSaving(false)
    }
  }

  const addSlot = async () => {
    setError('')
    try {
      await timetableAPI.createSlot({
        ...form,
        dayOfWeek: Number(form.dayOfWeek),
        period: Number(form.period),
        classId: Number(form.classId),
        teacherId: Number(form.teacherId),
        subjectId: Number(form.subjectId),
      })
      await load()
    } catch (err) {
      setError(err.response?.data?.message ?? 'Conflict or error')
    }
  }

  const refreshVersions = async () => {
    const response = await timetableAPI.getVersions(isAdmin && settings?.id ? { settingsId: settings.id } : undefined)
    const loadedVersions = response.data.data ?? []
    setVersions(loadedVersions)
    setSelectedVersionId((currentId) => loadedVersions.some((version) => String(version.id) === currentId)
      ? currentId
      : String(loadedVersions[0]?.id ?? ''))
    return loadedVersions
  }

  const publishVersion = async () => {
    if (!activeVersion) return
    try {
      await timetableAPI.publishVersion(activeVersion.id)
      const versionResponse = await timetableAPI.getVersion(activeVersion.id)
      setActiveVersion(versionResponse.data.data)
      setGenerationStatus('Timetable published successfully.')
      await refreshVersions()
    } catch (err) {
      setError(err.response?.data?.message ?? 'Could not publish timetable')
    }
  }

  const unpublishVersion = async () => {
    if (!activeVersion) return
    try {
      await timetableAPI.unpublishVersion(activeVersion.id)
      const versionResponse = await timetableAPI.getVersion(activeVersion.id)
      setActiveVersion(versionResponse.data.data)
      setGenerationStatus('Timetable unpublished.')
      await refreshVersions()
    } catch (err) {
      setError(err.response?.data?.message ?? 'Could not unpublish timetable')
    }
  }

  const archiveVersion = async () => {
    if (!activeVersion) return
    try {
      await timetableAPI.archiveVersion(activeVersion.id)
      const versionResponse = await timetableAPI.getVersion(activeVersion.id)
      setActiveVersion(versionResponse.data.data)
      setGenerationStatus('Timetable version archived.')
      await refreshVersions()
    } catch (err) {
      setError(err.response?.data?.message ?? 'Could not archive timetable')
    }
  }

  const saveEntryEdit = async (entry) => {
    try {
      await timetableAPI.updateEntry(activeVersion.id, entry.id, {
        day: Number(entryEdit.day),
        periodId: Number(entryEdit.periodId),
        teacherId: Number(entryEdit.teacherId),
        roomId: entryEdit.roomId ? Number(entryEdit.roomId) : null,
      })
      setEditingEntryId('')
      const response = await timetableAPI.getVersion(activeVersion.id)
      setActiveVersion(response.data.data)
      setGeneratedEntries(response.data.data.entries ?? [])
      setGenerationStatus('Timetable draft updated.')
    } catch (err) {
      setError(err.response?.data?.message ?? 'Edit rejected; timetable constraints were not satisfied')
    }
  }

  const compareSelectedVersions = async () => {
    if (!activeVersion || !compareVersionId) return
    try {
      const response = await timetableAPI.compareVersions({ leftId: activeVersion.id, rightId: compareVersionId })
      setComparison(response.data.data)
    } catch (err) {
      setError(err.response?.data?.message ?? 'Could not compare timetable versions')
    }
  }

  const downloadVersion = async () => {
    if (!activeVersion) return
    try {
      const response = await timetableAPI.exportVersion(activeVersion.id)
      const url = URL.createObjectURL(response.data)
      const link = document.createElement('a')
      link.href = url
      link.download = `timetable-${activeVersion.id}.csv`
      link.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(err.response?.data?.message ?? 'Could not export timetable')
    }
  }

  const saveTemplate = async () => {
    if (!activeVersion || !templateName.trim()) return
    try {
      const response = await timetableAPI.createTemplate({ name: templateName, versionId: activeVersion.id })
      setTemplates((current) => [response.data.data, ...current])
      setTemplateName('')
      setGenerationStatus('Timetable template saved.')
    } catch (err) {
      setError(err.response?.data?.message ?? 'Could not save timetable template')
    }
  }

  const applyTemplate = async (templateId) => {
    if (!settings?.id) return
    try {
      const response = await timetableAPI.applyTemplate(templateId, settings.id)
      await refreshVersions()
      setSelectedVersionId(String(response.data.data.id))
      setGenerationStatus('Template applied as a new draft.')
    } catch (err) {
      setError(err.response?.data?.message ?? 'Template did not fit this timetable')
    }
  }

  const createSubstitution = async () => {
    try {
      await timetableAPI.createSubstitution({
        ...substitutionForm,
        entryId: Number(substitutionForm.entryId),
        substituteTeacherId: Number(substitutionForm.substituteTeacherId),
      })
      setSubstitutionForm({ entryId: '', substituteTeacherId: '', date: '', reason: '' })
      const response = await timetableAPI.getSubstitutions()
      setSubstitutions(response.data.data ?? [])
      setGenerationStatus('Substitute teacher assigned.')
    } catch (err) {
      setError(err.response?.data?.message ?? 'Could not assign substitute teacher')
    }
  }

  const cancelSubstitution = async (substitutionId) => {
    try {
      await timetableAPI.cancelSubstitution(substitutionId)
      const response = await timetableAPI.getSubstitutions()
      setSubstitutions(response.data.data ?? [])
      setGenerationStatus('Substitution cancelled.')
    } catch (err) {
      setError(err.response?.data?.message ?? 'Could not cancel substitution')
    }
  }

  return (
    <Layout>
      <PageHeader title="Timetable" subtitle={isAdmin ? 'Configure, generate, and publish conflict-free schedules' : 'View the published timetable for your classes'} />
      {error && <Alert type="error">{error}</Alert>}
      {generationStatus && <p className="mb-4 text-sm text-slate-600" role="status">{generationStatus}</p>}

      {isAdmin && (
      <div>
      <Card className="p-4 mb-4 space-y-4">
        <h2 className="font-semibold text-lg">1. Configure the school week</h2>
        <Select
          label="Term"
          value={termId}
          onChange={(event) => setTermId(event.target.value)}
          options={allTerms.map((term) => ({ value: term.id, label: `${term.year} - ${term.name}${term.isLocked ? ' (locked)' : ''}` }))}
          placeholder="Choose a term"
        />
        <div>
          <p className="text-sm font-medium mb-2">Working days</p>
          <div className="flex flex-wrap gap-4">
            {DAYS.map((day) => (
              <label key={day.value} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={workingDays.includes(day.value)}
                  onChange={(event) => setWorkingDays(event.target.checked
                    ? [...workingDays, day.value].sort()
                    : workingDays.filter((value) => value !== day.value))}
                />
                {day.label}
              </label>
            ))}
          </div>
        </div>
        <div className="flex items-end gap-3">
          <Input label="Maximum teaching periods per day" type="number" min="1" value={maxPeriodsPerDay}
            onChange={(event) => setMaxPeriodsPerDay(event.target.value)} />
          <Button variant="secondary" onClick={addPeriod}>Add period</Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-500 border-b">
              <th className="p-2">Order</th><th className="p-2">Name</th><th className="p-2">Start</th>
              <th className="p-2">End</th><th className="p-2">Break</th><th className="p-2" />
            </tr></thead>
            <tbody>
              {periods.map((period, index) => (
                <tr key={`${period.orderIndex}-${index}`} className="border-b">
                  <td className="p-2">{index + 1}</td>
                  <td className="p-2"><input className="input-field" value={period.name}
                    onChange={(event) => setPeriods(periods.map((item, current) => current === index ? { ...item, name: event.target.value } : item))} /></td>
                  <td className="p-2"><input className="input-field" type="time" value={period.startTime}
                    onChange={(event) => setPeriods(periods.map((item, current) => current === index ? { ...item, startTime: event.target.value } : item))} /></td>
                  <td className="p-2"><input className="input-field" type="time" value={period.endTime}
                    onChange={(event) => setPeriods(periods.map((item, current) => current === index ? { ...item, endTime: event.target.value } : item))} /></td>
                  <td className="p-2"><input type="checkbox" checked={Boolean(period.isBreak)}
                    onChange={(event) => setPeriods(periods.map((item, current) => current === index ? { ...item, isBreak: event.target.checked } : item))} /></td>
                  <td className="p-2"><Button size="sm" variant="danger" onClick={() => setPeriods(periods.filter((_, current) => current !== index))}>Remove</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Button onClick={saveSettings} disabled={saving || !termId}>Save schedule settings</Button>
      </Card>

      <Card className="p-4 mb-4 space-y-4">
        <h2 className="font-semibold text-lg">2. Set teacher subject qualifications</h2>
        <Select label="Teacher" value={teacherId} onChange={(event) => setTeacherId(event.target.value)}
          options={teachers.map((teacher) => ({ value: teacher.id, label: teacher.fullName }))} />
        <div className="flex flex-wrap gap-4">
          {subjects.map((subject) => (
            <label key={subject.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={teacherSubjectIds.includes(Number(subject.id))}
                onChange={(event) => setTeacherSubjectIds(event.target.checked
                  ? [...teacherSubjectIds, Number(subject.id)]
                  : teacherSubjectIds.filter((id) => id !== Number(subject.id)))} />
              {subject.name}
            </label>
          ))}
        </div>
        <Button onClick={saveTeacherSubjects} disabled={saving || !teacherId}>Save qualifications</Button>
      </Card>

      <Card className="p-4 mb-4 space-y-4">
        <h2 className="font-semibold text-lg">3. Set teacher availability and workload limits</h2>
        <div className="grid md:grid-cols-4 gap-3 items-end">
          <Select label="Teacher" value={availabilityForm.teacherId}
            onChange={(event) => setAvailabilityForm({ ...availabilityForm, teacherId: event.target.value })}
            options={teachers.map((teacher) => ({ value: teacher.id, label: teacher.fullName }))} />
          <Select label="Day" value={availabilityForm.day}
            onChange={(event) => setAvailabilityForm({ ...availabilityForm, day: event.target.value })}
            options={DAYS.filter((day) => workingDays.includes(day.value)).map((day) => ({ value: day.value, label: day.label }))} />
          <Select label="Period" value={availabilityForm.periodId}
            onChange={(event) => setAvailabilityForm({ ...availabilityForm, periodId: event.target.value })}
            options={periods.filter((period) => !period.isBreak).map((period) => ({ value: period.id, label: period.name }))} />
          <Select label="Availability" value={availabilityForm.status}
            onChange={(event) => setAvailabilityForm({ ...availabilityForm, status: event.target.value })}
            options={[
              { value: 'UNAVAILABLE', label: 'Unavailable' },
              { value: 'AVAILABLE', label: 'Available' },
              { value: 'PREFERRED', label: 'Preferred' },
            ]} />
        </div>
        <Button variant="secondary" onClick={addAvailability}>Add availability rule</Button>
        <div className="flex flex-wrap gap-2 text-sm">
          {availability.map((item, index) => (
            <span key={`${item.teacherId}-${item.day}-${item.periodId}`} className="rounded bg-slate-100 px-2 py-1">
              {teachers.find((teacher) => Number(teacher.id) === Number(item.teacherId))?.fullName},
              {' '}{DAYS.find((day) => day.value === Number(item.day))?.label},
              {' '}{periods.find((period) => Number(period.id) === Number(item.periodId))?.name},
              {' '}{item.status}
              <button className="ml-2 text-red-600" onClick={() => setAvailability(availability.filter((_, current) => current !== index))}>Remove</button>
            </span>
          ))}
        </div>
        <Button onClick={saveAvailability} disabled={saving || !settings?.id}>Save availability</Button>
        <div className="grid md:grid-cols-4 gap-3 items-end border-t pt-4">
          <Select label="Teacher workload rule" value={ruleForm.teacherId}
            onChange={(event) => setRuleForm({ ...ruleForm, teacherId: event.target.value })}
            options={teachers.map((teacher) => ({ value: teacher.id, label: teacher.fullName }))} />
          <Input label="Maximum periods per day" type="number" min="1" value={ruleForm.maxPeriodsPerDay}
            onChange={(event) => setRuleForm({ ...ruleForm, maxPeriodsPerDay: event.target.value })} />
          <Input label="Maximum periods per week" type="number" min="1" value={ruleForm.maxPeriodsPerWeek}
            onChange={(event) => setRuleForm({ ...ruleForm, maxPeriodsPerWeek: event.target.value })} />
          <Button variant="secondary" onClick={addTeacherRule}>Add workload limit</Button>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          {teacherRules.map((item, index) => (
            <span key={item.teacherId} className="rounded bg-slate-100 px-2 py-1">
              {teachers.find((teacher) => Number(teacher.id) === Number(item.teacherId))?.fullName}:
              {' '}{item.maxPeriodsPerDay ?? 'no daily cap'}/day,
              {' '}{item.maxPeriodsPerWeek ?? 'no weekly cap'}/week
              <button className="ml-2 text-red-600" onClick={() => setTeacherRules(teacherRules.filter((_, current) => current !== index))}>Remove</button>
            </span>
          ))}
        </div>
        <Button onClick={saveTeacherRules} disabled={saving || !settings?.id}>Save workload limits</Button>
      </Card>

      <Card className="p-4 mb-4 space-y-4">
        <h2 className="font-semibold text-lg">4. Define weekly class and subject loads</h2>
        <div className="grid md:grid-cols-3 gap-3 items-end">
          <Input label="Add subject name" value={subjectForm.name}
            onChange={(event) => setSubjectForm({ ...subjectForm, name: event.target.value })} />
          <Input label="Grade (optional)" value={subjectForm.grade}
            onChange={(event) => setSubjectForm({ ...subjectForm, grade: event.target.value })} />
          <Button onClick={addSubject} disabled={!subjectForm.name.trim()}>Add subject</Button>
        </div>
        <div className="grid md:grid-cols-3 gap-3">
          <Select label="Class" value={requirementForm.classId}
            onChange={(event) => setRequirementForm({ ...requirementForm, classId: event.target.value })}
            options={classes.map((item) => ({ value: item.id, label: `${item.name} - Grade ${item.grade}` }))} />
          <Select label="Subject" value={requirementForm.subjectId}
            onChange={(event) => setRequirementForm({ ...requirementForm, subjectId: event.target.value })}
            options={subjects.map((subject) => ({ value: subject.id, label: subject.name }))} />
          <Select label="Assigned teacher (optional)" value={requirementForm.assignedTeacherId}
            onChange={(event) => setRequirementForm({ ...requirementForm, assignedTeacherId: event.target.value })}
            options={teachers.map((teacher) => ({ value: teacher.id, label: teacher.fullName }))} />
          <Select label="Required room type (optional)" value={requirementForm.preferredRoomType ?? ''}
            onChange={(event) => setRequirementForm({ ...requirementForm, preferredRoomType: event.target.value || null })}
            options={['CLASSROOM', 'LABORATORY', 'LIBRARY', 'HALL', 'ICT'].map((type) => ({ value: type, label: type }))} />
          <Input label="Lessons per week" type="number" min="1" value={requirementForm.lessonsPerWeek}
            onChange={(event) => setRequirementForm({ ...requirementForm, lessonsPerWeek: event.target.value })} />
          <Input label="Maximum lessons per day" type="number" min="1" value={requirementForm.maxLessonsPerDay}
            onChange={(event) => setRequirementForm({ ...requirementForm, maxLessonsPerDay: event.target.value })} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={requirementForm.requiresDoublePeriod}
              onChange={(event) => setRequirementForm({ ...requirementForm, requiresDoublePeriod: event.target.checked })} />
            Schedule in consecutive double periods
          </label>
        </div>
        <Button variant="secondary" onClick={addRequirement}>Add weekly requirement</Button>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-500 border-b">
              <th className="p-2">Class</th><th className="p-2">Subject</th><th className="p-2">Teacher</th>
              <th className="p-2">Weekly periods</th><th className="p-2">Daily max</th><th className="p-2">Double</th><th />
            </tr></thead>
            <tbody>
              {requirements.map((item, index) => (
                <tr key={`${item.classId}-${item.subjectId}-${index}`} className="border-b">
                  <td className="p-2">{item.class?.name ?? classes.find((value) => Number(value.id) === Number(item.classId))?.name}</td>
                  <td className="p-2">{item.subject?.name ?? subjects.find((value) => Number(value.id) === Number(item.subjectId))?.name}</td>
                  <td className="p-2">{item.assignedTeacher?.fullName ?? teachers.find((value) => Number(value.id) === Number(item.assignedTeacherId))?.fullName ?? 'Any qualified teacher'}</td>
                  <td className="p-2">{item.lessonsPerWeek}</td><td className="p-2">{item.maxLessonsPerDay}</td>
                  <td className="p-2">{item.requiresDoublePeriod ? 'Yes' : 'No'}</td>
                  <td className="p-2"><Button size="sm" variant="danger" onClick={() => setRequirements(requirements.filter((_, current) => current !== index))}>Remove</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Button onClick={saveRequirements} disabled={saving || !settings?.id}>Save weekly requirements</Button>
      </Card>

      <Card className="p-4 mb-4 space-y-3">
        <h2 className="font-semibold text-lg">5. Rooms (optional)</h2>
        <div className="grid md:grid-cols-3 gap-3 items-end">
          <Input label="Room name" value={roomForm.name} onChange={(event) => setRoomForm({ ...roomForm, name: event.target.value })} />
          <Select label="Room type" value={roomForm.type} onChange={(event) => setRoomForm({ ...roomForm, type: event.target.value })}
            options={['CLASSROOM', 'LABORATORY', 'LIBRARY', 'HALL', 'ICT'].map((type) => ({ value: type, label: type }))} />
          <Button onClick={addRoom}>Add room</Button>
        </div>
        <p className="text-sm text-slate-500">{rooms.length} rooms available. Add a preferred room type to a requirement through the API if that class needs a specific facility.</p>
      </Card>

      <Card className="p-4 mb-4 space-y-3">
        <h2 className="font-semibold text-lg">6. Generate a conflict-free draft</h2>
        <p className="text-sm text-slate-600">Generation checks exact weekly loads, teacher qualifications and availability, class/teacher/room clashes, daily limits, and double periods. An infeasible schedule is rejected without saving a draft.</p>
        <Button onClick={generate} disabled={saving || !settings?.id || !requirements.length}>Generate timetable</Button>
        {generatedEntries.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-slate-500 border-b">
                <th className="p-2">Day</th><th className="p-2">Period</th><th className="p-2">Class</th>
                <th className="p-2">Subject</th><th className="p-2">Teacher</th><th className="p-2">Room</th>
              </tr></thead>
              <tbody>
                {generatedEntries.map((entry) => (
                  <tr key={entry.id} className="border-b">
                    <td className="p-2">{DAYS.find((day) => day.value === entry.day)?.label ?? entry.day}</td>
                    <td className="p-2">{entry.period?.name}</td><td className="p-2">{entry.class?.name}</td>
                    <td className="p-2">{entry.subject?.name}</td><td className="p-2">{entry.teacher?.fullName}</td>
                    <td className="p-2">{entry.room?.name ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      </div>
      )}

      <Card className="p-4 mb-4 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-[220px] flex-1">
            <Select label="Timetable version" value={selectedVersionId}
              onChange={(event) => {
                setSelectedVersionId(event.target.value)
                setComparison(null)
              }}
              options={versions.map((version) => ({
                value: version.id,
                label: `${version.name} - ${version.status}${version.settings?.term?.name ? ` (${version.settings.term.name})` : ''}`,
              }))}
              placeholder="Choose a timetable version" />
          </div>
          {activeVersion && <Button variant="secondary" onClick={downloadVersion}>Export CSV</Button>}
          {isAdmin && activeVersion?.status === 'DRAFT' && <Button onClick={publishVersion}>Publish timetable</Button>}
          {isAdmin && activeVersion?.status === 'PUBLISHED' && <Button variant="secondary" onClick={unpublishVersion}>Unpublish</Button>}
          {isAdmin && activeVersion && activeVersion.status !== 'PUBLISHED' && activeVersion.status !== 'ARCHIVED' &&
            <Button variant="danger" onClick={archiveVersion}>Archive version</Button>}
        </div>
        {activeVersion && (
          <>
            <p className="text-sm text-slate-600">
              {activeVersion.name} · {activeVersion.status.toLowerCase()} · {generatedEntries.length} lesson assignments
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-slate-500 border-b">
                  <th className="p-2">Day</th><th className="p-2">Period</th><th className="p-2">Class</th>
                  <th className="p-2">Subject</th><th className="p-2">Teacher</th><th className="p-2">Room</th>
                  {isAdmin && activeVersion.status === 'DRAFT' && <th className="p-2">Actions</th>}
                </tr></thead>
                <tbody>
                  {generatedEntries.map((entry) => (
                    <tr key={entry.id} className="border-b">
                      <td className="p-2">
                        {editingEntryId === String(entry.id)
                          ? <Select value={entryEdit.day} onChange={(event) => setEntryEdit({ ...entryEdit, day: event.target.value })}
                              options={DAYS.filter((day) => activeVersion.settings.workingDays.includes(day.value)).map((day) => ({ value: day.value, label: day.label }))} />
                          : DAYS.find((day) => day.value === entry.day)?.label ?? entry.day}
                      </td>
                      <td className="p-2">
                        {editingEntryId === String(entry.id)
                          ? <Select value={entryEdit.periodId} onChange={(event) => setEntryEdit({ ...entryEdit, periodId: event.target.value })}
                              options={(activeVersion.settings.periods ?? []).filter((period) => !period.isBreak).map((period) => ({ value: period.id, label: period.name }))} />
                          : entry.period?.name}
                      </td>
                      <td className="p-2">{entry.class?.name}</td>
                      <td className="p-2">{entry.subject?.name}</td>
                      <td className="p-2">
                        {editingEntryId === String(entry.id)
                          ? <Select value={entryEdit.teacherId} onChange={(event) => setEntryEdit({ ...entryEdit, teacherId: event.target.value })}
                              options={teachers.map((teacher) => ({ value: teacher.id, label: teacher.fullName }))} />
                          : entry.teacher?.fullName}
                      </td>
                      <td className="p-2">
                        {editingEntryId === String(entry.id)
                          ? <Select value={entryEdit.roomId} onChange={(event) => setEntryEdit({ ...entryEdit, roomId: event.target.value })}
                              options={[{ value: '', label: 'No room' }, ...rooms.map((room) => ({ value: room.id, label: room.name }))]} />
                          : entry.room?.name ?? '-'}
                      </td>
                      {isAdmin && activeVersion.status === 'DRAFT' && (
                        <td className="p-2">
                          {editingEntryId === String(entry.id) ? (
                            <div className="flex gap-2">
                              <Button size="sm" onClick={() => saveEntryEdit(entry)}>Save</Button>
                              <Button size="sm" variant="secondary" onClick={() => setEditingEntryId('')}>Cancel</Button>
                            </div>
                          ) : (
                            <Button size="sm" variant="secondary" onClick={() => {
                              setEditingEntryId(String(entry.id))
                              setEntryEdit({
                                day: String(entry.day),
                                periodId: String(entry.periodId),
                                teacherId: String(entry.teacherId),
                                roomId: entry.roomId == null ? '' : String(entry.roomId),
                              })
                            }}>Edit</Button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      {isAdmin && activeVersion && (
        <div className="grid lg:grid-cols-2 gap-4 mb-4">
          <Card className="p-4 space-y-3">
            <h2 className="font-semibold">Compare timetable versions</h2>
            <Select label="Compare with" value={compareVersionId}
              onChange={(event) => setCompareVersionId(event.target.value)}
              options={versions.filter((version) => version.id !== activeVersion.id).map((version) => ({ value: version.id, label: `${version.name} (${version.status})` }))}
              placeholder="Choose another version" />
            <Button variant="secondary" onClick={compareSelectedVersions} disabled={!compareVersionId}>Compare</Button>
            {comparison && <div className="text-sm">
              <p>{comparison.changeCount} changes between {comparison.left.name} and {comparison.right.name}.</p>
              <ul className="mt-2 space-y-1">
                {comparison.changes.map((change, index) => (
                  <li key={`${change.type}-${index}`}>
                    {change.type}: {(change.after ?? change.before)?.class?.name} / {(change.after ?? change.before)?.subject?.name}
                    {' '}{(change.after ?? change.before)?.period?.name}
                  </li>
                ))}
              </ul>
            </div>}
          </Card>
          <Card className="p-4 space-y-3">
            <h2 className="font-semibold">Timetable templates</h2>
            <div className="flex gap-2">
              <Input label="Save current version as template" value={templateName}
                onChange={(event) => setTemplateName(event.target.value)} />
              <Button className="self-end" onClick={saveTemplate} disabled={!templateName.trim()}>Save</Button>
            </div>
            {templates.map((template) => (
              <div key={template.id} className="flex items-center justify-between gap-2 border-t pt-2 text-sm">
                <span>{template.name}</span>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => applyTemplate(template.id)} disabled={!settings?.id}>Apply to selected term</Button>
                  <Button size="sm" variant="danger" onClick={async () => {
                    try {
                      await timetableAPI.deleteTemplate(template.id)
                      setTemplates((current) => current.filter((item) => item.id !== template.id))
                    } catch (err) {
                      setError(err.response?.data?.message ?? 'Could not delete timetable template')
                    }
                  }}>Delete</Button>
                </div>
              </div>
            ))}
          </Card>
        </div>
      )}

      {isAdmin && activeVersion?.status === 'PUBLISHED' && (
        <Card className="p-4 mb-4 space-y-3">
          <h2 className="font-semibold">Assign a substitute teacher</h2>
          <div className="grid md:grid-cols-4 gap-3 items-end">
            <Select label="Lesson" value={substitutionForm.entryId}
              onChange={(event) => setSubstitutionForm({ ...substitutionForm, entryId: event.target.value })}
              options={generatedEntries.map((entry) => ({ value: entry.id, label: `${entry.class?.name} · ${entry.subject?.name} · ${DAYS[entry.day - 1]?.label} ${entry.period?.name}` }))} />
            <Select label="Substitute teacher" value={substitutionForm.substituteTeacherId}
              onChange={(event) => setSubstitutionForm({ ...substitutionForm, substituteTeacherId: event.target.value })}
              options={teachers.map((teacher) => ({ value: teacher.id, label: teacher.fullName }))} />
            <Input label="Date" type="date" value={substitutionForm.date}
              onChange={(event) => setSubstitutionForm({ ...substitutionForm, date: event.target.value })} />
            <Input label="Reason (optional)" value={substitutionForm.reason}
              onChange={(event) => setSubstitutionForm({ ...substitutionForm, reason: event.target.value })} />
          </div>
          <Button onClick={createSubstitution} disabled={!substitutionForm.entryId || !substitutionForm.substituteTeacherId || !substitutionForm.date}>Assign substitute</Button>
        </Card>
      )}

      {user && (
        <Card className="p-4 mb-4 space-y-3">
          <h2 className="font-semibold">Substitutions</h2>
          {substitutions.length === 0 && <p className="text-sm text-slate-500">No substitutions found.</p>}
          {substitutions.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-sm">
              <span>{item.date?.slice(0, 10)} · {item.entry?.class?.name} / {item.entry?.subject?.name} · {item.substituteTeacher?.fullName} ({item.status})</span>
              {isAdmin && item.status === 'ASSIGNED' &&
                <Button size="sm" variant="danger" onClick={() => cancelSubstitution(item.id)}>Cancel</Button>}
            </div>
          ))}
        </Card>
      )}

      {isAdmin && (
      <>
      <Card className="p-4 mb-4 grid md:grid-cols-3 gap-3">
        <Select label="Filter manual timetable by class" value={filterClass} onChange={(event) => setFilterClass(event.target.value)}
          options={[{ value: '', label: 'All classes' }, ...classes.map((item) => ({ value: item.id, label: item.name }))]} />
        <Select label="Class" value={form.classId} onChange={(event) => setForm({ ...form, classId: event.target.value })}
          options={classes.map((item) => ({ value: item.id, label: item.name }))} />
        <Select label="Teacher" value={form.teacherId} onChange={(event) => setForm({ ...form, teacherId: event.target.value })}
          options={teachers.map((item) => ({ value: item.id, label: item.fullName }))} />
        <Select label="Subject" value={form.subjectId} onChange={(event) => setForm({ ...form, subjectId: event.target.value })}
          options={subjects.map((item) => ({ value: item.id, label: item.name }))} />
        <Input label="Day (1=Mon)" type="number" min={1} max={5} value={form.dayOfWeek}
          onChange={(event) => setForm({ ...form, dayOfWeek: event.target.value })} />
        <Input label="Period" type="number" min={1} value={form.period}
          onChange={(event) => setForm({ ...form, period: event.target.value })} />
        <Input label="Room" value={form.room} onChange={(event) => setForm({ ...form, room: event.target.value })} />
        <Button onClick={addSlot} className="self-end">Add manual slot</Button>
      </Card>
      <Card>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-slate-500 border-b"><th className="p-2">Day</th><th className="p-2">P</th><th className="p-2">Class</th><th className="p-2">Subject</th><th className="p-2">Teacher</th><th /></tr></thead>
          <tbody>
            {slots.map((slot) => (
              <tr key={slot.id} className="border-b">
                <td className="p-2">{DAYS[slot.dayOfWeek - 1]?.label}</td>
                <td className="p-2">{slot.period}</td><td className="p-2">{slot.class?.name}</td>
                <td className="p-2">{slot.subject?.name}</td><td className="p-2">{slot.teacher?.fullName}</td>
                <td className="p-2"><Button size="sm" variant="secondary" onClick={async () => {
                  try {
                    await timetableAPI.deleteSlot(slot.id)
                    await load()
                  } catch (err) {
                    setError(err.response?.data?.message ?? 'Could not delete timetable slot')
                  }
                }}>Delete</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      </>
      )}
    </Layout>
  )
}
