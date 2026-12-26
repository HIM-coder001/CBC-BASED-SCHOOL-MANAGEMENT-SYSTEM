import { create } from 'zustand'

const VALID_ROLES = ['PLATFORM_ADMIN', 'ADMIN', 'TEACHER', 'STUDENT', 'PARENT']
const ACCESS_TOKEN_KEY = 'edulink_access_token'

const readStoredToken = () => {
  try {
    return window.sessionStorage.getItem(ACCESS_TOKEN_KEY)
  } catch {
    return null
  }
}

const writeStoredToken = (token) => {
  try {
    if (token) window.sessionStorage.setItem(ACCESS_TOKEN_KEY, token)
    else window.sessionStorage.removeItem(ACCESS_TOKEN_KEY)
  } catch {
    // Storage can be unavailable in private browsing; keep the token in memory.
  }
}

export const useAuthStore = create((set, get) => ({
  user: null,
  accessToken: readStoredToken(),
  isAuthenticated: false,
  isInitialized: false,
  checkingAuth: true,

  login: (user, token = null) => {
    if (!VALID_ROLES.includes(user?.role)) {
      writeStoredToken(null)
      set({
        user: null,
        accessToken: null,
        isAuthenticated: false,
        isInitialized: true,
        checkingAuth: false,
      })
      return
    }
    if (token) writeStoredToken(token)
    set({
      user,
      accessToken: token || get().accessToken || readStoredToken(),
      isAuthenticated: true,
      isInitialized: true,
      checkingAuth: false,
    })
  },

  setAccessToken: (token) => {
    writeStoredToken(token)
    set({ accessToken: token || null })
  },

  logout: () => {
    writeStoredToken(null)
    set({
      user: null,
      accessToken: null,
      isAuthenticated: false,
      isInitialized: true,
      checkingAuth: false,
    })
  },

  setCheckingAuth: () => set({ checkingAuth: true, isInitialized: false }),
  setInitialized: () => set({ isInitialized: true, checkingAuth: false }),
  setUser: (user) => set({ user }),
}))

export const useStudentStore = create((set) => ({
  students: [],
  loading: false,
  setStudents: (students) => set({ students }),
  setLoading: (loading) => set({ loading }),
}))

export const useAttendanceStore = create((set) => ({
  attendance: [],
  loading: false,
  setAttendance: (attendance) => set({ attendance }),
  setLoading: (loading) => set({ loading }),
}))

export const useGradeStore = create((set) => ({
  grades: [],
  loading: false,
  setGrades: (grades) => set({ grades }),
  setLoading: (loading) => set({ loading }),
}))
