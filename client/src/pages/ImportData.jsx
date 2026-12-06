import { useState } from 'react'
import Layout from '../components/Layout'
import { Card, Alert, PageHeader } from '../components/ui'
import { importAPI } from '../api'
import { notifyError, notifySuccess } from '../utils/toast'
import { Upload } from 'lucide-react'

export default function ImportData() {
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [loadingType, setLoadingType] = useState(null)

  const importFile = async (type, file) => {
    if (!file) return
    setLoadingType(type)
    setError('')
    setResult(null)
    try {
      const { data } = await importAPI[type](file)
      setResult(data.data)
      const rowErrors = data.data.errors?.length ?? 0
      if (data.data.created > 0) notifySuccess(`Created ${data.data.created} ${type} records.`)
      if (rowErrors > 0) notifyError(`${rowErrors} rows could not be imported.`)
      if (data.data.created === 0 && rowErrors === 0) notifySuccess('Import completed. No records needed to be added.')
    } catch (err) {
      const message = err.response?.data?.message ?? 'Import failed.'
      setError(message)
    } finally { setLoadingType(null) }
  }

  return (
    <Layout>
      <PageHeader title="Import Data" subtitle="Upload Excel files to bulk-import records" />
      {error && <Alert type="error" className="mb-4">{error}</Alert>}
      {result && (
        <div className={`mb-4 rounded-xl border p-4 text-sm ${result.errors?.length ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-emerald-200 bg-emerald-50 text-emerald-900'}`}>
          <div>Created {result.created} records. {result.errors?.length ? `${result.errors.length} row errors:` : 'No errors.'}</div>
          {!!result.errors?.length && (
            <ul className="mt-2 list-disc pl-5">
              {result.errors.map((item, index) => (
                <li key={`${item.row}-${index}`}>Row {item.row}: {item.message}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-6">
        {['students', 'teachers', 'classes', 'parents'].map(type => (
          <Card key={type} className="p-6 space-y-4">
            <h3 className="font-semibold capitalize">{type}</h3>
            <p className="text-sm text-slate-500">
              {{
                students: 'Columns: admission number, full name, gender, date of birth, class (optional)',
                teachers: 'Columns: email, fullname, tscno, phone, subject',
                classes: 'Columns: name, grade. Optional: stream',
                parents: 'Columns: fullname, email, phone. Optional: occupation',
              }[type]}
            </p>
            {type === 'students' && (
              <p className="text-xs text-slate-500">
                Class must match an existing class name. A grade-only value is accepted only when that grade has one class.
              </p>
            )}
            {type === 'parents' && (
              <p className="text-xs text-slate-500">
                Parent accounts are created with a random initial password. Parents should use Forgot password to set their own.
              </p>
            )}
            <label className="flex items-center gap-2 cursor-pointer text-brand-600 text-sm">
              <Upload className="w-4 h-4" />
              <input type="file" accept=".xlsx,.xls" className="hidden" disabled={loadingType !== null}
                onChange={e => importFile(type, e.target.files[0])} />
              {loadingType === type ? 'Importing…' : 'Choose Excel file'}
            </label>
          </Card>
        ))}
      </div>
    </Layout>
  )
}
