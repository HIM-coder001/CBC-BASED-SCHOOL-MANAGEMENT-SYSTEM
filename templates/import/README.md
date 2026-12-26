# EDU LINK import templates (CBC starter data)

Upload these `.xlsx` workbooks from **Import Data** in EDU LINK. Each workbook has three sheets:

1. **Data sheet** (first sheet) — column headings in row 1, pre-filled with editable CBC-aligned starter rows from row 2. Only this sheet is imported.
2. **Instructions & Example** — column notes and import rules. Ignored by the importer.
3. **CBC Reference** — Kenyan CBC levels and the learning areas tracked per grade in EDU LINK. Ignored by the importer.

> **Important:** the starter rows are sample CBC data. Replace names, admission numbers, emails, phone numbers and TSC numbers with your school's real records — or delete rows you do not need — before uploading. Blank rows are skipped.

## Files, columns and starter data

| File | Required columns | Optional columns | Starter rows |
| --- | --- | --- | --- |
| `classes.xlsx` | Name, Grade | Stream | 18 classes: Grade 1–9 with East and West streams |
| `students.xlsx` | Admission number, Full name, Gender, Date of birth | Class, NEMIS UPI | 36 learners, two per CBC class, with age-appropriate dates of birth |
| `teachers.xlsx` | Email, Full name, TSC No, Phone | Subject (defaults to General) | 18 teachers covering CBC learning areas from Lower Primary to Junior School |
| `parents.xlsx` | Full name, Email, Phone | Occupation | 18 parent/guardian contacts |

## Import order

1. **Classes** — import first so learners can be placed in them.
2. **Teachers** and **Parents** — either order.
3. **Students** — import after classes; Class must match an existing class name (or a grade with only one class).

## Important rules

- File type must be `.xlsx` and under 5 MB.
- Keep row 1 headings unchanged; the importer reads only the first worksheet.
- `Gender` must be `Male`, `Female` or `Other`.
- `Date of birth` must be `yyyy-mm-dd` (or a real Excel date) and the learner must be aged 3–25.
- Admission numbers and emails must be unique; phone numbers must be at least 7 characters.
- Teacher and parent accounts are created with random initial passwords; they should use **Forgot password** on the login page to set their own.
- Rows with errors are skipped and listed by row number; valid rows are still imported.
- Student import stops if the school reaches its plan's learner cap.

Regenerate the workbooks after changes with:

```bash
cd server
node scripts/generate-import-templates.js
```
