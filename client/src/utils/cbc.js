export const CBC_BANDS = [
  {
    key: 'PRE_PRIMARY',
    label: 'Pre-Primary',
    gradeLabel: 'PP1–PP2',
    areaLabel: 'Activity Areas',
    grades: ['PP1', 'PP2'],
    description: 'Early years activity areas that build foundational skills through play and exploration.',
  },
  {
    key: 'LOWER_PRIMARY',
    label: 'Lower Primary',
    gradeLabel: 'Grades 1–3',
    areaLabel: 'Learning Areas',
    grades: ['1', '2', '3'],
    description: 'Foundational literacy, numeracy and life skills for learners in Grades 1 to 3.',
  },
  {
    key: 'UPPER_PRIMARY',
    label: 'Upper Primary',
    gradeLabel: 'Grades 4–6',
    areaLabel: 'Learning Areas',
    grades: ['4', '5', '6'],
    description: 'Broad curriculum subjects that consolidate competencies ahead of Junior School.',
  },
  {
    key: 'JUNIOR_SCHOOL',
    label: 'Junior School',
    gradeLabel: 'Grades 7–9',
    areaLabel: 'Learning Areas',
    grades: ['7', '8', '9'],
    description: 'Nine core learning areas assessed under the KJSEA 8-level scale (72 maximum points).',
  },
  {
    key: 'SENIOR_SCHOOL',
    label: 'Senior School',
    gradeLabel: 'Grades 10–12',
    areaLabel: 'Core & Pathway Subjects',
    grades: ['10', '11', '12'],
    description: 'Core competencies plus a chosen pathway: STEM, Social Sciences, or Arts & Sports Science.',
  },
]

export const CBC_BAND_BY_KEY = Object.fromEntries(CBC_BANDS.map((band) => [band.key, band]))

export const SENIOR_PATHWAYS = [
  {
    key: 'STEM',
    label: 'STEM',
    fullLabel: 'Science, Technology, Engineering & Mathematics',
    description: 'Pure sciences, applied sciences and technical/engineering tracks.',
  },
  {
    key: 'SOCIAL_SCIENCES',
    label: 'Social Sciences',
    fullLabel: 'Social Sciences',
    description: 'Humanities, languages, business and social studies tracks.',
  },
  {
    key: 'ARTS_SPORTS_SCIENCE',
    label: 'Arts & Sports Science',
    fullLabel: 'Arts & Sports Science',
    description: 'Sports science, creative arts, design and performing arts tracks.',
  },
]

export const SENIOR_PATHWAY_BY_KEY = Object.fromEntries(
  SENIOR_PATHWAYS.map((pathway) => [pathway.key, pathway])
)

export const CBC_CORE_COMPETENCIES = [
  'Communication and Collaboration',
  'Critical Thinking and Problem Solving',
  'Imagination and Creativity',
  'Citizenship',
  'Learning to Learn',
  'Self-Efficacy',
  'Digital Literacy',
]

export const ALL_GRADES = CBC_BANDS.flatMap((band) => band.grades)

const GRADE_RANK = Object.fromEntries(ALL_GRADES.map((grade, index) => [grade, index]))

export const normalizeGrade = (grade) => {
  const raw = String(grade ?? '').trim().replace(/^grade\s*/i, '')
  if (!raw) return ''
  const prePrimary = raw.match(/^(?:pp\s*([12])|pre[\s-]*primary\s*([12]))$/i)
  if (prePrimary) return `PP${prePrimary[1] || prePrimary[2]}`
  const numeric = raw.match(/^0*(\d{1,2})$/)
  if (numeric) return String(Number(numeric[1]))
  return raw
}

export const gradeKey = (grade) => normalizeGrade(grade).toLowerCase()

export const gradeRank = (grade) => GRADE_RANK[normalizeGrade(grade)] ?? 999

export const gradeBand = (grade) => {
  const normalized = normalizeGrade(grade)
  if (!normalized) return null
  return CBC_BANDS.find((band) => band.grades.includes(normalized)) ?? null
}

export const isSeniorGrade = (grade) => gradeBand(grade)?.key === 'SENIOR_SCHOOL'

export const formatGrade = (grade) => {
  const raw = String(grade ?? '').trim()
  if (!raw) return 'Unassigned'
  if (raw.toLowerCase() === 'unassigned') return 'Unassigned'
  const normalized = normalizeGrade(raw)
  if (/^PP[12]$/.test(normalized)) return normalized
  if (/^\d{1,2}$/.test(normalized)) return `Grade ${normalized}`
  const numbered = raw.match(/^grade\s*(.+)$/i)
  return numbered ? `Grade ${numbered[1]}` : `Grade ${raw}`
}

export const gradeSelectLabel = (grade) => {
  const band = gradeBand(grade)
  const label = formatGrade(grade)
  return band ? `${label} · ${band.label}` : label
}

export const sortGrades = (grades = []) =>
  [...grades].sort((a, b) => gradeRank(a) - gradeRank(b) || String(a).localeCompare(String(b)))

const PATHWAY_ALIASES = {
  STEM: 'STEM',
  SCIENCE: 'STEM',
  SCIENCES: 'STEM',
  SOCIAL_SCIENCE: 'SOCIAL_SCIENCES',
  SOCIAL_SCIENCES: 'SOCIAL_SCIENCES',
  SOCIAL: 'SOCIAL_SCIENCES',
  ARTS_SPORTS_SCIENCE: 'ARTS_SPORTS_SCIENCE',
  ARTS_AND_SPORTS_SCIENCE: 'ARTS_SPORTS_SCIENCE',
  ARTS_SPORTS: 'ARTS_SPORTS_SCIENCE',
  ARTS: 'ARTS_SPORTS_SCIENCE',
}

export const normalizePathway = (pathway) => {
  const raw = String(pathway ?? '').trim()
  if (!raw) return null
  const key = raw
    .toUpperCase()
    .replace(/&/g, 'AND')
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  return PATHWAY_ALIASES[key] ?? null
}

export const pathwayLabel = (pathway) => {
  const key = normalizePathway(pathway)
  return key ? SENIOR_PATHWAY_BY_KEY[key]?.label ?? key : null
}

export const CBC_GRADE_OPTIONS = ALL_GRADES.map((value) => ({
  value,
  label: gradeSelectLabel(value),
}))

// Values used by class/fee forms that already store grades as "Grade 1", "PP1", etc.
export const CBC_FORM_GRADES = ALL_GRADES.map((grade) => formatGrade(grade))
