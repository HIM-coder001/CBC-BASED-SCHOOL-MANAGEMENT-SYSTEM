export const GRACE_DAYS = 7;
export const TRIAL_DAYS = 14;
export const TRIAL_PLAN = "SHULE";
export const DEFAULT_PLAN = "SHULE";

const CORE_ENTITLEMENTS = [
  "records",
  "attendance",
  "assignments",
  "cbc",
  "reportCards",
  "parentPortal",
  "feesManual",
  "imports",
  "analyticsBasic",
];

const SHULE_ENTITLEMENTS = [
  ...CORE_ENTITLEMENTS,
  "mpesa",
  "timetable",
  "exams",
  "nemis",
  "tpad",
  "messaging",
  "library",
  "discipline",
  "transport",
];

export const PLANS = {
  MSINGI: {
    code: "MSINGI",
    name: "Msingi",
    tagline: "Core CBC operations for smaller schools",
    price: 12000,
    currency: "KES",
    billingPeriod: "term",
    studentCap: 250,
    studentCapLabel: "Up to 250 learners",
    features: [
      "Up to 250 learners",
      "Student, teacher, class & parent records",
      "Attendance & assignments",
      "CBC assessments, competencies & report cards (PDF)",
      "Parent portal",
      "Fee structures, statements & manual payments",
      "Excel imports & basic analytics",
      "Email support",
    ],
    entitlements: CORE_ENTITLEMENTS,
  },
  SHULE: {
    code: "SHULE",
    name: "Shule",
    tagline: "Full operations for growing schools",
    price: 28000,
    currency: "KES",
    billingPeriod: "term",
    studentCap: 800,
    studentCapLabel: "Up to 800 learners",
    features: [
      "Up to 800 learners",
      "Everything in Msingi",
      "M-Pesa STK Push & Paybill fee reconciliation",
      "Invoices, defaulters, receipts & reminders",
      "Timetable generation, publishing & downloads",
      "Exams & analysis, NEMIS exports, TPAD",
      "Messaging, library, discipline & transport",
      "Priority support",
    ],
    entitlements: SHULE_ENTITLEMENTS,
  },
  TAASISI: {
    code: "TAASISI",
    name: "Taasisi",
    tagline: "Multi-campus groups and large institutions",
    price: 55000,
    currency: "KES",
    billingPeriod: "term",
    studentCap: null,
    studentCapLabel: "800+ learners / multi-campus",
    features: [
      "800+ learners & multi-campus",
      "Everything in Shule",
      "Custom branding & domain",
      "Advanced analytics & audit logs",
      "API access & integrations",
      "Data migration, onboarding & training",
      "Dedicated support & SLA",
    ],
    entitlements: [...SHULE_ENTITLEMENTS, "advancedAnalytics", "multiCampus", "customBranding", "apiAccess"],
  },
};

export const PLAN_CODES = Object.keys(PLANS);

export const publicPlans = () => PLAN_CODES.map((code) => {
  const plan = PLANS[code];
  return {
    code: plan.code,
    name: plan.name,
    tagline: plan.tagline,
    price: plan.price,
    currency: plan.currency,
    billingPeriod: plan.billingPeriod,
    studentCap: plan.studentCap,
    studentCapLabel: plan.studentCapLabel,
    features: plan.features,
    entitlements: plan.entitlements,
  };
});

export const FEATURE_LABELS = {
  mpesa: "M-Pesa fee collection",
  timetable: "Timetable generation",
  exams: "Exams & analysis",
  nemis: "NEMIS exports",
  tpad: "TPAD",
  messaging: "In-app messaging",
  library: "Library management",
  discipline: "Discipline management",
  transport: "Transport management",
  advancedAnalytics: "Advanced analytics & audit logs",
  multiCampus: "Multi-campus management",
  customBranding: "Custom branding",
  apiAccess: "API access",
};

export const FEATURE_ROUTES = [
  { feature: "mpesa", pattern: /^\/fees\/mpesa(?:\/|$)/ },
  { feature: "timetable", pattern: /^\/timetable(?:\/|$)/ },
  { feature: "exams", pattern: /^\/exams(?:\/|$)/ },
  { feature: "nemis", pattern: /^\/nemis(?:\/|$)/ },
  { feature: "tpad", pattern: /^\/tpad(?:\/|$)/ },
  { feature: "messaging", pattern: /^\/messages(?:\/|$)/ },
  { feature: "messaging", pattern: /^\/parents\/[^/]+\/messages(?:\/|$)/ },
  { feature: "messaging", pattern: /^\/parents\/messages(?:\/|$)/ },
  { feature: "library", pattern: /^\/library(?:\/|$)/ },
  { feature: "discipline", pattern: /^\/discipline(?:\/|$)/ },
  { feature: "transport", pattern: /^\/transport(?:\/|$)/ },
  { feature: "advancedAnalytics", pattern: /^\/analytics\/audit(?:\/|$)/ },
];

export const featureForPath = (path) => FEATURE_ROUTES.find((route) => route.pattern.test(path))?.feature ?? null;
