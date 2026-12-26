import axios from 'axios'
import { useAuthStore } from '../store/index'

const normalizeApiBaseUrl = (raw) => {
  const base = (raw || '/api').trim().replace(/\/+$/, '')
  if (!base || base === '/') return '/api'
  if (/^https?:\/\//i.test(base)) {
    try {
      const { pathname } = new URL(base)
      if (!pathname || pathname === '/') return `${base}/api/v1`
    } catch {
      return base
    }
  }
  return base
}

const API_BASE_URL = normalizeApiBaseUrl(import.meta.env.VITE_API_URL)

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
})

const NO_REFRESH_PATHS = [
  '/auth/login',
  '/auth/register-school',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/refresh',
  '/auth/logout',
]

const shouldSkipRefresh = (url = '') => NO_REFRESH_PATHS.some((path) => url.includes(path))

const setAuthHeader = (config, token) => {
  if (!token) return config
  if (config.headers && typeof config.headers.set === 'function') {
    config.headers.set('Authorization', `Bearer ${token}`)
  } else {
    config.headers = { ...(config.headers || {}), Authorization: `Bearer ${token}` }
  }
  return config
}

api.interceptors.request.use((config) => {
  if (config.skipAuthRefresh) return config
  const token = useAuthStore.getState().accessToken
  config._authToken = token || null
  return token ? setAuthHeader(config, token) : config
})

let refreshPromise = null

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config
    const status = error.response?.status
    const url = original?.url ?? ''

    if (status === 401 && original?._retry) {
      useAuthStore.getState().logout()
      return Promise.reject(error)
    }

    if (
      !original ||
      status !== 401 ||
      original._retry ||
      original.skipAuthRefresh ||
      shouldSkipRefresh(url)
    ) {
      return Promise.reject(error)
    }

    original._retry = true
    const tokenBefore = original._authToken ?? null
    const currentToken = useAuthStore.getState().accessToken
    if (currentToken && currentToken !== tokenBefore) {
      setAuthHeader(original, currentToken)
      return api(original)
    }
    try {
      if (!refreshPromise) {
        refreshPromise = api
          .post('/auth/refresh', null, { skipAuthRefresh: true })
          .then(({ data }) => {
            const payload = data?.data
            const token = payload?.token
            if (!token) throw new Error('Refresh response missing access token')
            const store = useAuthStore.getState()
            store.setAccessToken(token)
            if (payload.user) store.login(payload.user, token)
            return token
          })
          .finally(() => {
            refreshPromise = null
          })
      }
      const token = await refreshPromise
      setAuthHeader(original, token)
      return api(original)
    } catch {
      if (useAuthStore.getState().accessToken === tokenBefore) {
        useAuthStore.getState().logout()
      }
      return Promise.reject(error)
    }
  }
)

export const apiErrorMessage = (err, fallback = 'Something went wrong. Please try again.') => {
  const serverMessage = err?.response?.data?.message
  if (serverMessage) return serverMessage
  if (err?.code === 'ERR_NETWORK') return 'Could not reach the server. Check your connection and try again.'
  return fallback
}

export const authAPI = {
  login: (email, password) => api.post('/auth/login', { email, password }),
  registerSchool: (data) => api.post('/auth/register-school', data),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (email, code, password) => api.post('/auth/reset-password', { email, code, password }),
  adminResetPassword: (userId, password) => api.post('/auth/admin-reset-password', { userId, password }),
  me: () => api.get('/auth/me'),
  refresh: () => api.post('/auth/refresh'),
  logout: () => api.post('/auth/logout'),
}

export const userAPI = {
  getAll: (params) => api.get('/users', { params }),
  getById: (id) => api.get(`/users/${id}`),
  create: (data) => api.post('/users', data),
  update: (id, data) => api.put(`/users/${id}`, data),
  delete: (id) => api.delete(`/users/${id}`),
}

export const studentAPI = {
  getAll: (params) => api.get('/students', { params }),
  getMe: () => api.get('/students/me'),
  getById: (id) => api.get(`/students/${id}`),
  create: (data) => api.post('/students', data),
  update: (id, data) => api.put(`/students/${id}`, data),
  delete: (id) => api.delete(`/students/${id}`),
  deleteMany: (ids) => api.delete('/students/bulk-delete', { data: { ids } }),
}

export const teacherAPI = {
  getAll: (params) => api.get('/teachers', { params }),
  getById: (id) => api.get(`/teachers/${id}`),
  create: (data) => api.post('/teachers', data),
  update: (id, data) => api.put(`/teachers/${id}`, data),
  delete: (id) => api.delete(`/teachers/${id}`),
}

const ROSTER_PAGE_LIMIT = 200
const ROSTER_MAX_PAGES = 100

export const fetchAllStudents = async (params = {}) => {
  const all = []
  let page = 1
  let total = Infinity
  while (all.length < total) {
    if (page > ROSTER_MAX_PAGES) break
    const { data } = await studentAPI.getAll({ ...params, page, limit: ROSTER_PAGE_LIMIT })
    const payload = data?.data
    const batch = payload?.students ?? (Array.isArray(payload) ? payload : [])
    all.push(...batch)
    total = Number(payload?.total ?? all.length)
    if (!batch.length) break
    page += 1
  }
  return all
}

export const fetchAllTeachers = async (params = {}) => {
  const all = []
  let page = 1
  let total = Infinity
  while (all.length < total) {
    if (page > ROSTER_MAX_PAGES) break
    const { data } = await teacherAPI.getAll({ ...params, page, limit: ROSTER_PAGE_LIMIT })
    const payload = data?.data
    const batch = payload?.teachers ?? (Array.isArray(payload) ? payload : [])
    all.push(...batch)
    total = Number(payload?.total ?? all.length)
    if (!batch.length) break
    page += 1
  }
  return all
}

export const fetchAllParents = async (params = {}) => {
  const all = []
  let page = 1
  let total = Infinity
  while (all.length < total) {
    if (page > ROSTER_MAX_PAGES) break
    const { data } = await parentAPI.getAll({ ...params, page, limit: ROSTER_PAGE_LIMIT })
    const payload = data?.data
    const batch = payload?.parents ?? (Array.isArray(payload) ? payload : [])
    all.push(...batch)
    total = Number(payload?.total ?? all.length)
    if (!batch.length) break
    page += 1
  }
  return all
}

export const classAPI = {
  getAll: (params) => api.get('/classes', { params }),
  getById: (id) => api.get(`/classes/${id}`),
  create: (data) => api.post('/classes', data),
  update: (id, data) => api.put(`/classes/${id}`, data),
  delete: (id) => api.delete(`/classes/${id}`),
}

export const attendanceAPI = {
  getStudentAttendance: (studentId, params) => api.get(`/attendance/student/${studentId}`, { params }),
  getClassAttendance: (classId, params) => api.get(`/attendance/class/${classId}`, { params }),
  getReport: (params) => api.get('/attendance/report', { params }),
  create: (data) => api.post('/attendance', data),
  bulkCreate: (data) => api.post('/attendance/bulk', data),
  update: (id, data) => api.put(`/attendance/${id}`, data),
  delete: (id) => api.delete(`/attendance/${id}`),
}

export const assignmentAPI = {
  getAll: (params) => api.get('/assignments', { params }),
  getStudent: (studentId) => api.get(`/assignments/student/${studentId}`),
  getStats: (id) => api.get(`/assignments/${id}/stats`),
  create: (data) => api.post('/assignments', data),
  submit: (assignmentId, studentId, data) => api.put(`/assignments/${assignmentId}/submit/${studentId}`, data),
  submitFile: (assignmentId, studentId, formData) =>
    api.put(`/assignments/${assignmentId}/submit/${studentId}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  grade: (assignmentId, studentId, data) => api.put(`/assignments/${assignmentId}/grade/${studentId}`, data),
  downloadSubmission: (assignmentId, studentId) =>
    api.get(`/assignments/${assignmentId}/submissions/${studentId}/file`, { responseType: 'blob' }),
  update: (id, data) => api.put(`/assignments/${id}`, data),
  delete: (id) => api.delete(`/assignments/${id}`),
}

export const assessmentAPI = {
  getAll: (params) => api.get('/assessments', { params }),
  getSummary: (params) => api.get('/assessments/summary', { params }),
  getMarkbook: (params) => api.get('/assessments/markbook', { params }),
  saveMatrix: (data) => api.post('/assessments/matrix', data),
  downloadTemplate: (params) => api.get('/assessments/import/template', { params, responseType: 'blob' }),
  importMarks: (file, params) => {
    const fd = new FormData()
    fd.append('file', file)
    return api.post('/assessments/import', fd, {
      params,
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
  create: (data) => api.post('/assessments', data),
  bulkCreate: (data) => api.post('/assessments/bulk', data),
  update: (id, data) => api.put(`/assessments/${id}`, data),
  delete: (id) => api.delete(`/assessments/${id}`),
}

export const learningAreaAPI = {
  getAll: () => api.get('/learning-areas'),
  syncCatalog: () => api.post('/learning-areas/catalog/sync'),
  create: (data) => api.post('/learning-areas', data),
  update: (id, data) => api.put(`/learning-areas/${id}`, data),
  delete: (id) => api.delete(`/learning-areas/${id}`),
  createStrand: (areaId, data) => api.post(`/learning-areas/${areaId}/strands`, data),
  deleteStrand: (strandId) => api.delete(`/learning-areas/strands/${strandId}`),
  createSubStrand: (strandId, data) => api.post(`/learning-areas/strands/${strandId}/sub-strands`, data),
  deleteSubStrand: (subStrandId) => api.delete(`/learning-areas/sub-strands/${subStrandId}`),
}

export const competencyAPI = {
  getStudent: (studentId, params) => api.get(`/competencies/student/${studentId}`, { params }),
  getReport: (params) => api.get('/competencies/report', { params }),
  create: (data) => api.post('/competencies', data),
  update: (id, data) => api.put(`/competencies/${id}`, data),
  delete: (id) => api.delete(`/competencies/${id}`),
}

export const skillAssessmentAPI = {
  getByCompetency: (competencyId) => api.get(`/skill-assessments/competency/${competencyId}`),
  create: (data) => api.post('/skill-assessments', data),
  update: (id, data) => api.put(`/skill-assessments/${id}`, data),
  delete: (id) => api.delete(`/skill-assessments/${id}`),
}

export const learnerProfileAPI = {
  getAll: (params) => api.get('/learner-profiles', { params }),
  create: (data) => api.post('/learner-profiles', data),
  update: (id, data) => api.put(`/learner-profiles/${id}`, data),
  delete: (id) => api.delete(`/learner-profiles/${id}`),
}

export const parentAPI = {
  getAll: (params) => api.get('/parents', { params }),
  getMe: () => api.get('/parents/me'),
  getDetails: (id) => api.get(`/parents/${id}`),
  linkStudents: (id, data) => api.put(`/parents/${id}/students`, data),
  getChildrenGrades: (parentId) => api.get(`/parents/${parentId}/grades`),
  getChildrenReportCards: (parentId) => api.get(`/parents/${parentId}/report-cards`),
  getChildrenAttendance: (parentId, params) => api.get(`/parents/${parentId}/attendance`, { params }),
  getChildrenAssignments: (parentId, params) => api.get(`/parents/${parentId}/assignments`, { params }),
  getMessages: (parentId) => api.get(`/parents/${parentId}/messages`),
  sendMessage: (parentId, data) => api.post(`/parents/${parentId}/messages`, data),
  markMessageRead: (messageId) => api.put(`/parents/messages/${messageId}/read`),
  create: (data) => api.post('/parents', data),
  update: (id, data) => api.put(`/parents/${id}`, data),
  delete: (id) => api.delete(`/parents/${id}`),
}

export const reportCardAPI = {
  getAll: (params) => api.get('/report-cards', { params }),
  generate: (data) => api.post('/report-cards/generate', data),
  bulkPreview: (params) => api.get('/report-cards/bulk/preview', { params }),
  bulkGenerate: (data) => api.post('/report-cards/bulk', data),
  delete: (id) => api.delete(`/report-cards/${id}`),
}

export const settingsAPI = {
  get: () => api.get('/settings'),
  update: (data) => api.put('/settings', data),
}

export const messageAPI = {
  getInbox: () => api.get('/messages/inbox'),
  markRead: (id) => api.put(`/messages/${id}/read`),
  reply: (data) => api.post('/messages/reply', data),
}

export const feeAPI = {
  getStructures: () => api.get('/fees/structures'),
  createStructure: (data) => api.post('/fees/structures', data),
  setupTerm: (data) => api.post('/fees/structures/bulk', data),
  deleteStructure: (id) => api.delete(`/fees/structures/${id}`),
  getOverview: (params) => api.get('/fees/overview', { params }),
  getPayments: (params) => api.get('/fees/payments', { params }),
  recordPayment: (data) => api.post('/fees/payments', data),
  getStatement: (studentId, params) => api.get(`/fees/statement/${studentId}`, { params }),
  initiateMpesa: (data) => api.post('/fees/mpesa/pay', data),
  getPaymentStatus: (checkoutRequestId) => api.get(`/fees/mpesa/status/${checkoutRequestId}`),
  generateInvoices: (data) => api.post('/fees/invoices/generate', data),
  getInvoices: (params) => api.get('/fees/invoices', { params }),
  getDefaulters: (params) => api.get('/fees/defaulters', { params }),
  receiptPDF: (paymentId) => api.get(`/fees/receipt/${paymentId}/pdf`, { responseType: 'blob' }),
}

export const exportAPI = {
  gradesJSON: (params) => api.get('/export/grades/json', { params, responseType: 'blob' }),
  gradesCSV: (params) => api.get('/export/grades/csv', { params, responseType: 'blob' }),
  gradesExcel: (params) => api.get('/export/grades/excel', { params, responseType: 'blob' }),
  reportCardPDF: (reportCardId) => api.get(`/export/report-card/${reportCardId}/pdf`, { responseType: 'blob' }),
  classReportCardsZip: (params) => api.get('/export/report-cards/class/zip', { params, responseType: 'blob' }),
  competencyReport: (params) => api.get('/export/competency-report/excel', { params, responseType: 'blob' }),
  reportCardsExcel: (params) => api.get('/export/report-cards/excel', { params, responseType: 'blob' }),
}

export const importAPI = {
  students: (file) => {
    const fd = new FormData()
    fd.append('file', file)
    return api.post('/import/students', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
  },
  teachers: (file) => {
    const fd = new FormData()
    fd.append('file', file)
    return api.post('/import/teachers', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
  },
  classes: (file) => {
    const fd = new FormData()
    fd.append('file', file)
    return api.post('/import/classes', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
  },
  parents: (file) => {
    const fd = new FormData()
    fd.append('file', file)
    return api.post('/import/parents', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
  },
  getJobs: () => api.get('/import/jobs'),
}

export const analyticsAPI = {
  dashboard: (params) => api.get('/analytics/dashboard', { params }),
  feePeriods: () => api.get('/analytics/fee-periods'),
  summary: (params) => api.get('/analytics/summary', { params }),
  classPerformance: (params) => api.get('/analytics/class-performance', { params }),
  audit: () => api.get('/analytics/audit'),
}

export const academicAPI = {
  getYears: () => api.get('/academic/years'),
  createYear: (data) => api.post('/academic/years', data),
  deleteYear: (id) => api.delete(`/academic/years/${id}`),
  createTerm: (data) => api.post('/academic/terms', data),
  lockTerm: (id) => api.put(`/academic/terms/${id}/lock`),
}

export const timetableAPI = {
  getSubjects: () => api.get('/timetable/subjects'),
  createSubject: (data) => api.post('/timetable/subjects', data),
  get: (params) => api.get('/timetable', { params }),
  createSlot: (data) => api.post('/timetable', data),
  deleteSlot: (id) => api.delete(`/timetable/${id}`),
  getSettings: (params) => api.get('/timetable/settings', { params }),
  saveSettings: (data) => api.put('/timetable/settings', data),
  saveRequirements: (settingsId, requirements) => api.put(`/timetable/settings/${settingsId}/requirements`, { requirements }),
  saveAvailability: (settingsId, availability) => api.put(`/timetable/settings/${settingsId}/availability`, { availability }),
  saveTeacherRules: (settingsId, rules) => api.put(`/timetable/settings/${settingsId}/teacher-rules`, { rules }),
  saveTeacherSubjects: (teacherId, subjectIds) => api.put(`/timetable/teachers/${teacherId}/subjects`, { subjectIds }),
  getTeacherSubjects: (teacherId) => api.get(`/timetable/teachers/${teacherId}/subjects`),
  getRooms: () => api.get('/timetable/rooms'),
  createRoom: (data) => api.post('/timetable/rooms', data),
  generate: (data) => api.post('/timetable/generate', data),
  getGenerationJob: (jobId) => api.get(`/timetable/jobs/${jobId}`),
  getVersions: (params) => api.get('/timetable/versions', { params }),
  getVersion: (versionId, params) => api.get(`/timetable/versions/${versionId}`, { params }),
  publishVersion: (versionId) => api.put(`/timetable/versions/${versionId}/publish`),
  unpublishVersion: (versionId) => api.put(`/timetable/versions/${versionId}/unpublish`),
  archiveVersion: (versionId) => api.put(`/timetable/versions/${versionId}/archive`),
  updateEntry: (versionId, entryId, data) => api.put(`/timetable/versions/${versionId}/entries/${entryId}`, data),
  compareVersions: (params) => api.get('/timetable/versions/compare', { params }),
  exportVersion: (versionId, params) => api.get(`/timetable/versions/${versionId}/export.csv`, { params, responseType: 'blob' }),
  getTemplates: () => api.get('/timetable/templates'),
  createTemplate: (data) => api.post('/timetable/templates', data),
  applyTemplate: (templateId, settingsId) => api.post(`/timetable/templates/${templateId}/apply`, { settingsId }),
  deleteTemplate: (templateId) => api.delete(`/timetable/templates/${templateId}`),
  getSubstitutions: (params) => api.get('/timetable/substitutions', { params }),
  createSubstitution: (data) => api.post('/timetable/substitutions', data),
  cancelSubstitution: (id) => api.put(`/timetable/substitutions/${id}/cancel`),
}

export const transportAPI = {
  getRoutes: () => api.get('/transport/routes'),
  createRoute: (data) => api.post('/transport/routes', data),
  getDrivers: () => api.get('/transport/drivers'),
  createDriver: (data) => api.post('/transport/drivers', data),
  getVehicles: () => api.get('/transport/vehicles'),
  createVehicle: (data) => api.post('/transport/vehicles', data),
  assignStudent: (data) => api.post('/transport/assign', data),
}

export const disciplineAPI = {
  getRecords: (params) => api.get('/discipline/records', { params }),
  createRecord: (data) => api.post('/discipline/records', data),
  deleteRecord: (id) => api.delete(`/discipline/records/${id}`),
  getEvents: () => api.get('/discipline/events'),
  createEvent: (data) => api.post('/discipline/events', data),
}

export const libraryAPI = {
  getBooks: () => api.get('/library/books'),
  createBook: (data) => api.post('/library/books', data),
  getLoans: () => api.get('/library/loans'),
  loan: (data) => api.post('/library/loans', data),
  returnBook: (id) => api.put(`/library/loans/${id}/return`),
}

export const tpadAPI = {
  getAll: (params) => api.get('/tpad', { params }),
  save: (data) => api.post('/tpad', data),
  review: (id, data) => api.put(`/tpad/${id}/review`, data),
}

export const examAPI = {
  getSessions: () => api.get('/exams/sessions'),
  createSession: (data) => api.post('/exams/sessions', data),
  deleteSession: (id) => api.delete(`/exams/sessions/${id}`),
  recordResult: (data) => api.post('/exams/results', data),
  getAnalysis: (sessionId) => api.get(`/exams/sessions/${sessionId}/analysis`),
}

export const nemisAPI = {
  exportStudents: () => api.get('/nemis/export/students', { responseType: 'blob' }),
  exportTeachers: () => api.get('/nemis/export/teachers', { responseType: 'blob' }),
  updateUpi: (data) => api.put('/nemis/upi', data),
}

export const schoolAPI = {
  getAll: () => api.get('/schools'),
  create: (data) => api.post('/schools', data),
  getNotifications: () => api.get('/schools/notifications'),
}

export const billingAPI = {
  getSubscription: () => api.get('/billing/subscription'),
  getTerms: () => api.get('/billing/terms'),
  getPayments: () => api.get('/billing/payments'),
  initiateMpesa: (data) => api.post('/billing/mpesa', data),
  getPaymentStatus: (checkoutRequestId) =>
    api.get(`/billing/payments/status/${encodeURIComponent(checkoutRequestId)}`),
}

export default api
