import { useState } from 'react'
import { Link } from 'react-router-dom'
import { EduLinkLogoWhite } from '../components/EduLinkLogo'
import EduLinkLogo from '../components/EduLinkLogo'
import {
  Users, GraduationCap, DollarSign, BarChart3, CalendarCheck,
  FileText, Award, MessageSquare, Shield, BookOpen, ChevronDown,
  CheckCircle, ArrowRight, Bus, Settings,
  Mail, MapPin, Zap, Globe, Menu, X,
} from 'lucide-react'

const NAV_LINKS = [
  { label: 'Features', href: '#features' },
  { label: 'How it works', href: '#how-it-works' },
  { label: 'Pricing', href: '#pricing' },
  { label: 'FAQ', href: '#faq' },
  { label: 'Contact', href: '#contact' },
]

/* ── FEATURES ──────────────────────────────────────────────────────────── */
const FEATURES = [
  { Icon: Users,         color: 'bg-brand-100 text-brand-600',   title: 'Student Management',          desc: 'Enroll, track, and manage every learner from admission onward with full CBC profile support.' },
  { Icon: Award,         color: 'bg-brand-100 text-brand-600', title: 'Assessments & Report Cards',  desc: 'KJSEA EE1–BE2 learning-area scoring, competency levels, and auto-generated CBC report cards with PDF export.' },
  { Icon: BarChart3,     color: 'bg-brand-100 text-brand-600', title: 'Analytics & Insights',        desc: 'Visualise performance across learning areas, terms, and classes. Spot at-risk learners before they fall behind.' },
  { Icon: DollarSign,    color: 'bg-emerald-100 text-emerald-600', title: 'Fee Management & Invoicing', desc: 'Set fee structures per grade and term, record M-Pesa payments, and generate invoices and defaulter lists.' },
  { Icon: CalendarCheck, color: 'bg-amber-100  text-amber-600',  title: 'Timetable & Room Scheduling', desc: 'Build conflict-free weekly timetables. Assign teachers, subjects, and rooms across all classes.' },
  { Icon: MessageSquare, color: 'bg-rose-100   text-rose-600',   title: 'Parent-Teacher Communication', desc: 'Secure in-app messaging, absence SMS alerts, and a dedicated parent portal for real-time visibility.' },
]

/* ── STEPS ─────────────────────────────────────────────────────────────── */
const STEPS = [
  { n: 1, title: 'Set up your school',          desc: 'Add your school details, academic year and terms, then import students, teachers, classes and parents from Excel or enter them manually.' },
  { n: 2, title: 'Run daily operations',        desc: 'Mark attendance, record CBC assessments, track fees, and keep staff, learners and parents connected from one dashboard.' },
  { n: 3, title: 'Generate reports & exports',  desc: 'Produce CBC report cards, fee statements, attendance summaries, and NEMIS JSON exports in a few clicks.' },
]

/* ── ROLES ─────────────────────────────────────────────────────────────── */
const ROLES = {
  Admin: {
    headline: 'Admin: whole campus command center',
    desc: 'Full visibility and control across every department: students, staff, curriculum, fees, analytics, and settings.',
    stats: [{ label: 'Total Students', val: '247' }, { label: 'Fee Collection', val: '94%' }],
    features: ['Manage students, teachers, classes, and parents', 'Set fee structures and generate M-Pesa invoices', 'Generate NEMIS exports for the Ministry', 'School-wide analytics and audit logs', 'Timetable builder and academic calendar'],
  },
  Teacher: {
    headline: 'Teacher: everything to teach and report',
    desc: 'Record CBC assessments, manage assignments, track competencies, and communicate with parents. All in one workflow.',
    stats: [{ label: 'My Classes', val: '4' }, { label: 'Pending Reports', val: '12' }],
    features: ['Mark attendance per class or student', 'Record KJSEA EE1–BE2 levels per learning area', 'Create and grade assignments with feedback', 'Generate learner profiles per term', 'Submit TPAD performance appraisals'],
  },
  Student: {
    headline: 'Student: always in the loop',
    desc: 'View your assignments, competency progress, attendance record, and CBC report cards from any device.',
    stats: [{ label: 'Assignments Due', val: '3' }, { label: 'Attendance', val: '96%' }],
    features: ['Submit assignments via text or file upload', 'View KJSEA EE1–BE2 levels per learning area', 'Download personal CBC report cards', 'Track your attendance record by term', 'View class timetable'],
  },
  Parent: {
    headline: 'Parent: your child, your dashboard',
    desc: 'A dedicated portal to pay fees, track attendance, monitor grades, and message teachers directly.',
    stats: [{ label: 'Fee Balance', val: 'KES 0' }, { label: 'Attendance', val: '98%' }],
    features: ['Pay school fees via M-Pesa from your phone', 'View real-time attendance and CBC grades', 'Download report cards as PDF', 'Send messages to class teachers', 'Track assignment submission status'],
  },
}

/* ── PRICING ───────────────────────────────────────────────────────────── */
const PRICING = [
  {
    code: 'MSINGI',
    name: 'Msingi',
    price: 'KES 12,000',
    period: '/term',
    desc: 'Core CBC operations for smaller schools — up to 250 learners.',
    features: [
      'Up to 250 learners',
      'Student, teacher, class & parent records',
      'Attendance, assignments & CBC report cards',
      'Parent portal & manual fee statements',
      'Excel imports & basic analytics',
      'Email support',
    ],
    cta: 'Start 14-day Msingi trial',
    highlight: false,
  },
  {
    code: 'SHULE',
    name: 'Shule',
    price: 'KES 28,000',
    period: '/term',
    desc: 'Full operations for growing schools — up to 800 learners.',
    features: [
      'Up to 800 learners',
      'Everything in Msingi',
      'M-Pesa STK Push & Paybill reconciliation',
      'Invoices, defaulters & receipts',
      'Timetable generation & downloads',
      'Exams, NEMIS exports, TPAD & messaging',
      'Library, discipline & transport',
      'Priority support',
    ],
    cta: 'Start 14-day Shule trial',
    highlight: true,
  },
  {
    code: 'TAASISI',
    name: 'Taasisi',
    price: 'KES 55,000',
    period: '/term',
    desc: 'Multi-campus groups and large institutions — 800+ learners.',
    features: [
      '800+ learners & multi-campus',
      'Everything in Shule',
      'Custom branding & domain',
      'Advanced analytics & audit logs',
      'API access & integrations',
      'Data migration, onboarding & training',
      'Dedicated support & SLA',
    ],
    cta: 'Contact sales',
    highlight: false,
    contact: true,
  },
]

/* ── FAQ ───────────────────────────────────────────────────────────────── */
const FAQ = [
  { q: 'How long does it take to set up EDU LINK for my school?',       a: 'Setup is guided: add your school details and academic term dates, then import students, teachers, classes, and parents from Excel or enter them manually. No technical skills are required.' },
  { q: "Is EDU LINK aligned with Kenya's CBC curriculum?", a: 'Yes, built from the ground up for CBC. All learning areas and the eight-level KJSEA EE1–BE2 grading scale are built in.' },
  { q: 'How does subscription billing work?', a: "EDU LINK is billed per school term in Kenyan shillings, aligned to your school's actual academic term dates. Choose Msingi (KES 12,000/term, up to 250 learners), Shule (KES 28,000/term, up to 800 learners), or Taasisi (KES 55,000/term, 800+ learners and multi-campus). Every new school starts with a 14-day free trial on its chosen plan, and renewing early extends your existing coverage." },
  { q: 'What happens when my subscription expires?', a: 'You get a 7-day read-only grace period where you can view your data but cannot make changes. After that, access to the school workspace is locked until you recharge. Administrators can still sign in to pay and restore access immediately.' },
  { q: 'Can I add more students than my plan allows?', a: 'No. Each plan has a learner cap (250 for Msingi, 800 for Shule, and no cap for Taasisi). Adding or importing students beyond the cap is blocked until you upgrade. Your existing learner records are always retained.' },
  { q: 'Can parents pay fees directly through EDU LINK?',                a: 'Yes, on the Shule and Taasisi plans. Parents pay via M-Pesa STK Push (prompt sent to their phone) or Paybill, and payments reconcile automatically with the invoicing module. Msingi supports manual fee records, statements and payment history.' },
  { q: 'Does EDU LINK integrate with the NEMIS portal?',                 a: 'EDU LINK stores UPI numbers and can export a JSON file of student and teacher records. It is not a live NEMIS portal connection.' },
  { q: "Is my school's data private from other schools?",               a: "Yes. Each school's records are stored and accessed separately, so users only see data belonging to their own school." },
]

/* ── FOOTER LINKS ──────────────────────────────────────────────────────── */
const FOOTER = {
  Product: [
    { label: 'Features', href: '#features' },
    { label: 'How it works', href: '#how-it-works' },
    { label: 'Pricing', href: '#pricing' },
    { label: 'FAQ', href: '#faq' },
  ],
  'Get started': [
    { label: 'Create school', to: '/register' },
    { label: 'Sign in', to: '/login' },
    { label: 'Contact sales', href: 'mailto:hello@edulink.ke?subject=EDU%20LINK%20enquiry' },
    { label: 'Email support', href: 'mailto:hello@edulink.ke' },
  ],
}

/* ══════════════════════════════════════════════════════════════════════════
   COMPONENT
══════════════════════════════════════════════════════════════════════════ */
export default function Landing() {
  const [activeRole, setActiveRole]   = useState('Admin')
  const [openFaq, setOpenFaq]         = useState(null)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const role = ROLES[activeRole]

  return (
    <div className="min-h-screen bg-white" style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>

      {/* ══ NAV ══════════════════════════════════════════════════════════ */}
      <nav className="sticky top-0 z-50 bg-white border-b border-slate-100 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <EduLinkLogo size={32} />

          <div className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            {NAV_LINKS.map(({ label, href }) => (
              <a key={label} href={href}
                className="hover:text-brand-600 transition-colors">{label}</a>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <Link to="/login" className="hidden sm:block text-sm font-medium text-slate-600 hover:text-brand-600 transition-colors">
              Sign in
            </Link>
            <Link to="/register"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold transition-all">
              Create school
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(open => !open)}
              className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-brand-600 transition-colors"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              aria-controls="landing-mobile-menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div id="landing-mobile-menu" className="md:hidden border-t border-slate-100 bg-white px-4 sm:px-6 py-4 shadow-lg">
            <div className="flex flex-col gap-1">
              {NAV_LINKS.map(({ label, href }) => (
                <a
                  key={label}
                  href={href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-brand-600 transition-colors"
                >
                  {label}
                </a>
              ))}
              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="mt-2 rounded-lg border border-slate-200 px-3 py-2.5 text-center text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors sm:hidden"
              >
                Sign in
              </Link>
            </div>
          </div>
        )}
      </nav>

      {/* ══ HERO ═════════════════════════════════════════════════════════ */}
      <section className="relative overflow-hidden" style={{ background: 'linear-gradient(135deg, #f0f4ff 0%, #fafbff 50%, #f5f0ff 100%)' }}>
        {/* Subtle dot grid */}
        <div className="absolute inset-0 opacity-30"
          style={{ backgroundImage: 'radial-gradient(circle, #c7d2fe 1px, transparent 1px)', backgroundSize: '28px 28px' }} />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-28">
          <div className="grid lg:grid-cols-2 gap-12 items-center">

            {/* Left : text */}
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-100 border border-brand-200 mb-6">
                <span className="w-1.5 h-1.5 rounded-full bg-brand-500" />
                <span className="text-brand-700 text-xs font-semibold">Built for Kenya&apos;s CBC curriculum</span>
              </div>

              <h1 className="text-4xl lg:text-5xl font-extrabold text-slate-900 leading-[1.1] tracking-tight mb-6">
                Run your CBC school<br />
                from one<br />
                <span className="text-brand-600">simple dashboard</span>
              </h1>

              <p className="text-slate-500 text-lg leading-relaxed mb-8 max-w-lg">
                Connect teachers, learners, parents, and administrators in one platform built for Kenya&apos;s CBC curriculum — with CBC report cards, M-Pesa fee collection, NEMIS exports, and termly KES billing.
              </p>

              <div className="flex flex-col sm:flex-row gap-3 mb-10">
                <Link to="/register"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold transition-all shadow-lg shadow-brand-200">
                  Start 14-day free trial <ArrowRight className="w-4 h-4" />
                </Link>
                <a href="#pricing"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-white hover:bg-slate-50 text-slate-700 font-semibold border border-slate-200 transition-all">
                  See pricing
                </a>
              </div>

              {/* Trust row */}
              <div className="flex flex-wrap items-center gap-5 text-xs text-slate-500">
                {['14-day free trial', 'Termly KES billing', 'M-Pesa fee collection', 'CBC-aligned report cards'].map(t => (
                  <span key={t} className="flex items-center gap-1.5">
                    <CheckCircle className="w-3.5 h-3.5 text-brand-500 shrink-0" />{t}
                  </span>
                ))}
              </div>
            </div>

            {/* Right : dashboard mockup */}
            <div className="relative">
              <div className="absolute -inset-4 bg-brand-500/10 rounded-3xl blur-2xl" />
              <div className="relative rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
                {/* Browser bar */}
                <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 flex items-center gap-2">
                  <div className="flex gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-red-400" />
                    <div className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                    <div className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                  </div>
                  <div className="flex-1 mx-3 bg-white rounded border border-slate-200 h-5 flex items-center px-2">
                    <span className="text-slate-400 text-[10px]">Sample dashboard preview — illustrative data</span>
                  </div>
                </div>

                {/* Dashboard content */}
                <div className="flex" style={{ minHeight: 320 }}>
                  {/* Mini sidebar */}
                  <div className="w-12 bg-[#0f172a] flex flex-col items-center py-3 gap-2.5">
                    <div className="mb-1">
                      <EduLinkLogoWhite size={28} variant="icon" />
                    </div>
                    {[BarChart3, Users, GraduationCap, CalendarCheck, DollarSign, Award, MessageSquare, Settings].map((Icon, i) => (
                      <div key={i} className={`w-7 h-7 rounded-lg flex items-center justify-center ${i === 0 ? 'bg-brand-600' : ''}`}>
                        <Icon className={`w-3.5 h-3.5 ${i === 0 ? 'text-white' : 'text-slate-600'}`} />
                      </div>
                    ))}
                  </div>

                  {/* Main area */}
                  <div className="flex-1 p-4 bg-slate-50 space-y-3">
                    {/* Header */}
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="h-4 w-28 bg-slate-800 rounded font-bold text-xs flex items-center pl-1 text-slate-800" style={{ background: 'transparent' }}>
                          <span className="text-xs font-bold text-slate-800">Dashboard</span>
                        </div>
                        <div className="text-[9px] text-slate-400 mt-0.5">Term 2 · 2026</div>
                      </div>
                      <div className="flex gap-1.5">
                        <div className="h-6 w-16 bg-brand-600 rounded-lg flex items-center justify-center">
                          <span className="text-white text-[9px] font-semibold">+ Add Student</span>
                        </div>
                      </div>
                    </div>

                    {/* Stat cards */}
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { label: 'Students', val: '247', color: 'bg-brand-50 border-brand-100', text: 'text-brand-700' },
                        { label: 'Attendance', val: '94%', color: 'bg-emerald-50 border-emerald-100', text: 'text-emerald-700' },
                        { label: 'Fee Collected', val: '89%', color: 'bg-brand-50 border-brand-100', text: 'text-brand-700' },
                      ].map(({ label, val, color, text }) => (
                        <div key={label} className={`${color} border rounded-xl p-2.5`}>
                          <div className="text-[9px] text-slate-500">{label}</div>
                          <div className={`text-sm font-bold ${text}`}>{val}</div>
                        </div>
                      ))}
                    </div>

                    {/* Chart area */}
                    <div className="bg-white rounded-xl border border-slate-200 p-3">
                      <div className="text-[9px] font-semibold text-slate-600 mb-2">CBC Assessment Overview · Grade 4</div>
                      <div className="flex items-end gap-0.5" style={{ height: 60 }}>
                        {[55,70,45,85,60,90,50,75,65,80,95,72].map((h, i) => (
                          <div key={i} className="flex-1 rounded-t"
                            style={{ height: `${h}%`, background: i === 10 ? '#2563eb' : i % 3 === 0 ? '#bfdbfe' : '#dbeafe' }} />
                        ))}
                      </div>
                      <div className="flex justify-between mt-1">
                        {['EE','ME','AE','BE'].map(s => (
                          <span key={s} className="text-[8px] text-slate-400">{s}</span>
                        ))}
                      </div>
                    </div>

                    {/* Recent row */}
                    <div className="bg-white rounded-xl border border-slate-200 p-2.5">
                      <div className="text-[9px] font-semibold text-slate-600 mb-1.5">Recent Payments</div>
                      {[
                        { name: 'Amina Wanjiru', amt: 'KES 12,500', status: 'Paid' },
                        { name: 'Brian Ochieng', amt: 'KES 8,200', status: 'Partial' },
                      ].map(({ name, amt, status }) => (
                        <div key={name} className="flex items-center justify-between py-1 border-t border-slate-50 first:border-0">
                          <span className="text-[9px] text-slate-700">{name}</span>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[9px] font-semibold text-slate-800">{amt}</span>
                            <span className={`text-[7px] px-1.5 py-0.5 rounded-full font-semibold ${status === 'Paid' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{status}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ══ FEATURE ICON STRIP ═══════════════════════════════════════════ */}
      <section className="bg-white border-y border-slate-100 py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-4">
            {[
              { Icon: Award,         label: 'CBC Assessments' },
              { Icon: DollarSign,    label: 'M-Pesa Payments' },
              { Icon: FileText,      label: 'Report Cards' },
              { Icon: Globe,         label: 'NEMIS Export' },
              { Icon: CalendarCheck, label: 'Attendance' },
              { Icon: BarChart3,     label: 'Analytics' },
              { Icon: Bus,           label: 'Transport' },
              { Icon: BookOpen,      label: 'Library' },
            ].map(({ Icon, label }) => (
              <div key={label} className="flex items-center gap-2 text-slate-500 text-sm font-medium">
                <Icon className="w-4 h-4 text-brand-500" />
                {label}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══ FEATURES ═════════════════════════════════════════════════════ */}
      <section id="features" className="py-20 bg-white scroll-mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-14">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight mb-3">
              Built for how Kenyan CBC schools <br className="hidden sm:block" />actually operate
            </h2>
            <p className="text-slate-500 max-w-xl mx-auto">
              From admission and attendance to CBC report cards, fees, and NEMIS exports — every module is designed around your school&apos;s termly workflow.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map(({ Icon, color, title, desc }) => (
              <div key={title}
                className="group p-6 rounded-2xl border border-slate-100 bg-white hover:border-brand-200 hover:shadow-lg transition-all duration-200">
                <div className={`w-10 h-10 rounded-xl ${color} flex items-center justify-center mb-4`}>
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-slate-800 mb-2 text-sm">{title}</h3>
                <p className="text-xs text-slate-500 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══ HOW IT WORKS ═════════════════════════════════════════════════ */}
      <section id="how-it-works" className="py-20 bg-slate-50 scroll-mt-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-14">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight mb-3">
              Get your school running in three simple steps
            </h2>
            <p className="text-slate-500 max-w-lg mx-auto">
              A guided setup that gets your school onto EDU LINK without technical help.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8 relative">
            {/* Connector line */}
            <div className="hidden md:block absolute top-8 left-1/4 right-1/4 h-px bg-gradient-to-r from-brand-200 via-brand-400 to-brand-200" />
            {STEPS.map(({ n, title, desc }) => (
              <div key={n} className="relative bg-white rounded-2xl border border-slate-200 p-6 shadow-soft">
                <div className="w-14 h-14 rounded-2xl bg-brand-600 text-white flex items-center justify-center font-extrabold text-xl mb-5 shadow-lg shadow-brand-200">
                  {n}
                </div>
                <h3 className="font-bold text-slate-800 mb-2">{title}</h3>
                <p className="text-sm text-slate-500 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══ ROLES ════════════════════════════════════════════════════════ */}
      <section id="roles" className="py-20 bg-white scroll-mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight mb-3">
              One platform for every member of your school
            </h2>
            <p className="text-slate-500">Purpose-built views for administrators, teachers, learners, and parents.</p>
          </div>

          {/* Role tabs */}
          <div className="flex justify-center mb-8">
            <div className="inline-flex flex-wrap justify-center bg-slate-100 rounded-xl p-1 gap-1">
              {Object.keys(ROLES).map(r => (
                <button key={r} type="button" onClick={() => setActiveRole(r)}
                  aria-pressed={activeRole === r}
                  className={`px-5 py-2 rounded-lg text-sm font-semibold transition-all ${activeRole === r ? 'bg-brand-600 text-white shadow-md' : 'text-slate-600 hover:text-slate-800'}`}>
                  {r}
                </button>
              ))}
            </div>
          </div>

          {/* Role content */}
          <div className="grid lg:grid-cols-2 gap-10 items-center">
            {/* Left : text */}
            <div>
              <h3 className="text-2xl font-bold text-slate-900 mb-3">{role.headline}</h3>
              <p className="text-slate-500 mb-6 leading-relaxed">{role.desc}</p>

              {/* Mini stat chips */}
              <div className="flex gap-3 mb-6">
                {role.stats.map(({ label, val }) => (
                  <div key={label} className="bg-brand-50 border border-brand-100 rounded-xl px-4 py-3">
                    <div className="text-xl font-extrabold text-brand-700">{val}</div>
                    <div className="text-xs text-slate-500">{label}</div>
                  </div>
                ))}
              </div>

              <ul className="space-y-3">
                {role.features.map(f => (
                  <li key={f} className="flex items-center gap-3 text-sm text-slate-700">
                    <div className="w-5 h-5 rounded-full bg-brand-100 flex items-center justify-center shrink-0">
                      <CheckCircle className="w-3 h-3 text-brand-600" />
                    </div>
                    {f}
                  </li>
                ))}
              </ul>

              <Link to={activeRole === 'Admin' ? '/register' : '/login'}
                className="mt-8 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold transition-all">
                {activeRole === 'Admin' ? 'Create a school account' : `Sign in as ${activeRole}`} <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {/* Right : role UI mockup */}
            <div className="relative">
              <div className="absolute -inset-3 bg-brand-100/60 rounded-3xl blur-xl" />
              <div className="relative bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
                <div className="bg-[#0f172a] text-white px-4 py-3 flex items-center gap-3">
                  <div className="w-6 h-6 rounded bg-brand-600 flex items-center justify-center text-xs font-bold">{activeRole[0]}</div>
                  <span className="text-sm font-semibold">{activeRole} Portal</span>
                  <span className="ml-auto text-xs text-slate-400">Sample view · Term 2 2026</span>
                </div>
                <div className="p-4 space-y-3 bg-slate-50" style={{ minHeight: 280 }}>
                  {/* Role-specific mini dashboard */}
                  <div className="grid grid-cols-2 gap-3">
                    {role.stats.map(({ label, val }) => (
                      <div key={label} className="bg-white rounded-xl border border-slate-100 p-3 shadow-soft">
                        <div className="text-xs text-slate-400">{label}</div>
                        <div className="text-lg font-extrabold text-brand-600">{val}</div>
                      </div>
                    ))}
                  </div>
                  <div className="bg-white rounded-xl border border-slate-100 p-3 shadow-soft">
                    <div className="text-xs font-semibold text-slate-600 mb-2">{role.features[0]}</div>
                    <div className="space-y-1.5">
                      {['Grade 4 Mango', 'Grade 5 Cedar', 'Grade 6 Baobab'].map((cls) => (
                        <div key={cls} className="flex items-center justify-between py-1.5 border-b border-slate-50 last:border-0">
                          <span className="text-xs text-slate-700">{cls}</span>
                          <div className="flex gap-1">
                            {['EE','ME','AE'].map((s, j) => (
                              <span key={s} className={`text-[9px] px-1.5 py-0.5 rounded font-semibold ${j === 0 ? 'bg-brand-100 text-brand-700' : j === 1 ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{s}</span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-100 p-3 shadow-soft">
                    <div className="text-xs font-semibold text-slate-600 mb-1.5">Recent Activity</div>
                    {[`${role.features[1]}`, `${role.features[2]}`].map((item, i) => (
                      <div key={i} className="flex items-center gap-2 py-1 text-[10px] text-slate-500">
                        <div className="w-1.5 h-1.5 rounded-full bg-brand-400" />
                        {item}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ══ HONEST PROOF BAND ════════════════════════════════════════════ */}
      <section className="py-14" style={{ background: 'linear-gradient(135deg, #1e3a8a 0%, #1d4ed8 50%, #1e3a8a 100%)' }}>
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-8 text-center">
            {[
              { val: 'CBC',    label: 'KJSEA EE1–BE2 grading built in' },
              { val: 'KES',    label: 'Termly billing in shillings' },
              { val: 'M-Pesa', label: 'Fee collection & reconciliation' },
              { val: 'NEMIS',  label: 'Student & teacher JSON export' },
            ].map(({ val, label }) => (
              <div key={label}>
                <div className="text-2xl sm:text-4xl font-extrabold text-white mb-1">{val}</div>
                <div className="text-brand-300 text-sm font-medium">{label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══ CBC WORKFLOW PROOF ═══════════════════════════════════════════ */}
      <section className="py-20 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-14">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight mb-3">
              Built around the CBC school term
            </h2>
            <p className="text-slate-500">Practical tools for the work Kenyan schools do every term.</p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                Icon: Award,
                title: 'CBC assessment & report cards',
                desc: 'Record KJSEA EE1–BE2 levels per learning area, preview school-branded report cards, and download them as PDFs.',
              },
              {
                Icon: DollarSign,
                title: 'Fees, invoices & M-Pesa',
                desc: 'Set termly fee structures by grade, track invoices and payments, and reconcile M-Pesa fee collection on Shule and Taasisi.',
              },
              {
                Icon: CalendarCheck,
                title: 'Day-to-day school operations',
                desc: 'Attendance, timetables, assignments, messaging, NEMIS exports, library, discipline, transport, and TPAD in one workspace.',
              },
            ].map(({ Icon, title, desc }) => (
              <div key={title} className="bg-white rounded-2xl border border-slate-100 p-6 shadow-soft">
                <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-slate-800 mb-2 text-sm">{title}</h3>
                <p className="text-sm text-slate-500 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══ PRICING ══════════════════════════════════════════════════════ */}
      <section id="pricing" className="py-20 bg-white scroll-mt-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-14">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight mb-3">
              Simple termly pricing in Kenyan <br className="hidden sm:block" />shillings
            </h2>
            <p className="text-slate-500">One price per school, per term — aligned to your actual academic term dates. Every new school starts with a 14-day free trial.</p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {PRICING.map(({ code, name, price, period, desc, features, cta, highlight, contact }) => {
              const ctaClass = `w-full py-2.5 rounded-xl font-semibold text-sm text-center transition-all block ${highlight
                ? 'bg-white text-brand-700 hover:bg-brand-50'
                : 'bg-brand-600 text-white hover:bg-brand-700'}`
              return (
              <div key={name}
                className={`rounded-2xl p-7 flex flex-col relative ${highlight
                  ? 'bg-brand-600 text-white shadow-2xl shadow-brand-300 md:scale-[1.02]'
                  : 'bg-white border border-slate-200 shadow-soft'}`}>
                {highlight && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 bg-amber-400 text-amber-900 text-xs font-bold rounded-full whitespace-nowrap">
                    Most Popular
                  </div>
                )}
                <div className={`text-sm font-semibold mb-2 ${highlight ? 'text-brand-200' : 'text-brand-600'}`}>{name}</div>
                <div className="flex items-end gap-1 mb-1">
                  <span className={`text-4xl font-extrabold ${highlight ? 'text-white' : 'text-slate-900'}`}>{price}</span>
                  <span className={`text-sm pb-1 ${highlight ? 'text-brand-200' : 'text-slate-400'}`}>{period}</span>
                </div>
                <p className={`text-sm mb-6 ${highlight ? 'text-brand-200' : 'text-slate-500'}`}>{desc}</p>
                <ul className="space-y-2.5 mb-8 flex-1">
                  {features.map(f => (
                    <li key={f} className={`flex items-center gap-2 text-sm ${highlight ? 'text-white' : 'text-slate-700'}`}>
                      <CheckCircle className={`w-4 h-4 shrink-0 ${highlight ? 'text-brand-200' : 'text-brand-500'}`} />
                      {f}
                    </li>
                  ))}
                </ul>
                {contact ? (
                  <a href="mailto:hello@edulink.ke?subject=EDU%20LINK%20Taasisi%20plan" className={ctaClass}>{cta}</a>
                ) : (
                  <Link to={`/register?plan=${code}`} className={ctaClass}>{cta}</Link>
                )}
              </div>
              )
            })}
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {[
              { title: 'Billed per term in KES', text: "Prices are per school, per term in Kenyan shillings, aligned to your school's academic term dates." },
              { title: '7-day read-only grace period', text: 'If a subscription is not renewed, the workspace becomes read-only for 7 days before access is locked. Administrators can still sign in to renew.' },
              { title: 'Trial & M-Pesa', text: 'Every new school starts with a 14-day free trial on its chosen plan. M-Pesa fee collection is available on Shule and Taasisi; Msingi supports manual fee records.' },
            ].map(({ title, text }) => (
              <div key={title} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-sm font-semibold text-slate-800">{title}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══ FAQ ══════════════════════════════════════════════════════════ */}
      <section id="faq" className="py-20 bg-slate-50 scroll-mt-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-14">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight mb-3">
              Everything you need to know about <br />EDU LINK
            </h2>
          </div>

          <div className="space-y-3">
            {FAQ.map(({ q, a }, i) => (
              <div key={q} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-soft">
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === i ? null : i)}
                  aria-expanded={openFaq === i}
                  aria-controls={`faq-panel-${i}`}
                  className="w-full flex items-center justify-between px-5 py-4 text-left gap-4">
                  <span className="font-semibold text-slate-800 text-sm">{q}</span>
                  <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${openFaq === i ? 'rotate-180' : ''}`} />
                </button>
                {openFaq === i && (
                  <div id={`faq-panel-${i}`} className="px-5 pb-4 text-sm text-slate-500 leading-relaxed border-t border-slate-100 pt-3">
                    {a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══ FINAL CTA ════════════════════════════════════════════════════ */}
      <section className="py-24 relative overflow-hidden" style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 50%, #0f172a 100%)' }}>
        <div className="absolute inset-0 opacity-[0.04]"
          style={{ backgroundImage: 'radial-gradient(circle, white 1px, transparent 1px)', backgroundSize: '28px 28px' }} />
        <div className="relative max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand-500/20 border border-brand-500/30 mb-6">
            <Zap className="w-3.5 h-3.5 text-brand-400" />
            <span className="text-brand-300 text-xs font-semibold">CBC-aligned · M-Pesa fee collection · NEMIS export</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight mb-4">
            Ready to run your school term <br />on EDU LINK?
          </h2>
          <p className="text-slate-400 mb-8 text-lg">
            Set up your school, import your records, and manage CBC assessments, fees, and reporting from one dashboard.
          </p>
          <Link to="/register"
            className="inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-bold text-base transition-all shadow-xl shadow-brand-900/40 hover:-translate-y-0.5">
            Start 14-day free trial <ArrowRight className="w-4 h-4" />
          </Link>
          <p className="mt-4 text-xs text-slate-500">Termly billing in KES, aligned to your school&apos;s academic term dates.</p>
        </div>
      </section>

      {/* ══ FOOTER ═══════════════════════════════════════════════════════ */}
      <footer id="contact" className="bg-[#0a0f1e] border-t border-white/8 pt-14 pb-8 scroll-mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-12">
            {/* Brand col */}
            <div className="col-span-2">
              <EduLinkLogoWhite size={30} />
              <p className="mt-3 text-slate-500 text-sm max-w-xs leading-relaxed">
                Kenya&apos;s CBC-aligned school management platform. Built for teachers, parents, and administrators who care about outcomes.
              </p>
            </div>

            {/* Link cols */}
            {Object.entries(FOOTER).map(([heading, links]) => (
              <div key={heading}>
                <p className="text-white text-xs font-bold uppercase tracking-widest mb-4">{heading}</p>
                <ul className="space-y-2.5">
                  {links.map(({ label, href, to }) => (
                    <li key={label}>
                      {to ? (
                        <Link to={to} className="text-slate-500 text-sm hover:text-white transition-colors">{label}</Link>
                      ) : (
                        <a href={href} className="text-slate-500 text-sm hover:text-white transition-colors">{label}</a>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {/* Contact row */}
          <div className="flex flex-wrap gap-6 pb-8 border-b border-white/8 text-sm text-slate-500">
            <a href="mailto:hello@edulink.ke" className="flex items-center gap-2 hover:text-white transition-colors">
              <Mail className="w-4 h-4 text-brand-500" />hello@edulink.ke
            </a>
            <span className="flex items-center gap-2"><MapPin className="w-4 h-4 text-brand-500" />Nairobi, Kenya</span>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
            <span>© {new Date().getFullYear()} EDU LINK. All rights reserved.</span>
            <div className="flex flex-wrap items-center justify-center gap-4">
              <span className="flex items-center gap-1.5"><Shield className="w-3 h-3" />Each school&apos;s data isolated</span>
              <span className="flex items-center gap-1.5"><CheckCircle className="w-3 h-3" />CBC &amp; KJSEA aligned</span>
              <span className="flex items-center gap-1.5"><CalendarCheck className="w-3 h-3" />Termly KES billing</span>
            </div>
          </div>
        </div>
      </footer>

    </div>
  )
}
