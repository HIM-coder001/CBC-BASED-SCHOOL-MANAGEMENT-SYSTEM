# EDU LINK import templates

Upload these `.xlsx` workbooks from **Import Data** in EDU LINK. Each workbook has two sheets:

1. **Data sheet** (first sheet) — column headings in row 1, ready for your rows from row 2. Only this sheet is imported.
2. **Instructions & Example** — column notes, rules and sample rows for reference. Ignored by the importer.

## Files and required columns

| File | Required columns | Optional columns |
| --- | --- | --- |
| `classes.xlsx` | Name, Grade | Stream |
| `students.xlsx` | Admission number, Full name, Gender, Date of birth | Class, NEMIS UPI |
| `teachers.xlsx` | Email, Full name, TSC No, Phone | Subject (defaults to General) |
| `parents.xlsx` | Full name, Email, Phone | Occupation |

## Import order

1. **Classes** — import classes first so learners can be placed in them.
2. **Teachers** and **Parents** — either order.
3. **Students** — import after classes; optional Class must match an existing class name (or a grade that has only one class).

## Important rules

- File type must be `.xlsx` and under 5 MB.
- Keep row 1 headings unchanged; do not add an extra sheet before the data sheet.
- Keep `Admission number`, `Phone`, `TSC No` and `NEMIS UPI` columns as Text to avoid Excel dropping leading zeros.
- `Gender` must be `Male`, `Female` or `Other`.
- `Date of birth` must be `yyyy-mm-dd` (or a real Excel date) and the learner must be aged 3–25.
- Teacher and parent accounts are created with random initial passwords; they should use **Forgot password** on the login page to set their own.
- Rows with errors are skipped and listed by row number; valid rows are still imported.
- Student import stops if the school reaches its plan's learner cap.

Regenerate the workbooks after header changes with:

```bash
cd server
node scripts/generate-import-templates.js
```
