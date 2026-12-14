import { create } from 'zustand'

const VALID_ROLES = ['PLATFORM_ADMIN', 'ADMIN', 'TEACHER', 'STUDENT', 'PARENT']

export const useAuthStore = create((set) => ({
  user: null,
  isAuthenticated: false,
  isInitialized: false,

  login: (user) => {
    if (!VALID_ROLES.includes(user?.role)) {
      set({ user: null, isAuthenticated: false, isInitialized: true })
      return
    }
    set({
      user,
      isAuthenticated: true,
      isInitialized: true,
    })
  },

  logout: () => {
    set({
      user: null,
      isAuthenticated: false,
      isInitialized: true,
    })
  },

  setInitialized: () => set((state) => ({ ...state, isInitialized: true })),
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
