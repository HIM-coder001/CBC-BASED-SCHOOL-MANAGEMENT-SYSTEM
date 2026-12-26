const normalizeLabel = (value) => String(value ?? "")
  .normalize("NFKC")
  .trim()
  .toLowerCase()
  .replace(/[^a-z0-9]/g, "");

export const normalizeImportHeader = (value) =>
  normalizeLabel(value).replace(/(optional|required)$/, "");

const normalizeGrade = (value) => normalizeLabel(value).replace(/^grade/, "");

export const findImportedClass = (value, classes) => {
  const label = String(value ?? "").trim();
  const normalizedLabel = normalizeLabel(label);
  if (!normalizedLabel) return { classId: null, error: null };

  const namedMatches = classes.filter((item) => normalizeLabel(item.name) === normalizedLabel);
  if (namedMatches.length === 1) return { classId: namedMatches[0].id, error: null };
  if (namedMatches.length > 1) {
    return { classId: null, error: `Class "${label}" matches multiple classes; include the class stream.` };
  }

  const structuredMatches = classes.filter((item) => {
    const grade = normalizeGrade(item.grade);
    const stream = normalizeLabel(item.stream);
    const labels = [
      `${grade}${stream}`,
      `grade${grade}${stream}`,
      `${grade}grade${stream}`,
    ];
    return labels.includes(normalizedLabel);
  });
  if (structuredMatches.length === 1) {
    return { classId: structuredMatches[0].id, error: null };
  }
  if (structuredMatches.length > 1) {
    return { classId: null, error: `Class "${label}" matches multiple classes; include the full class name.` };
  }

  const grade = normalizeGrade(label);
  const gradeMatches = classes.filter((item) => normalizeGrade(item.grade) === grade);
  if (gradeMatches.length === 1) return { classId: gradeMatches[0].id, error: null };
  if (gradeMatches.length > 1) {
    return { classId: null, error: `Grade "${label}" has multiple classes; include the class name or stream.` };
  }

  return { classId: null, error: `Class "${label}" does not match a class in this school.` };
};

export const normalizeImportedGender = (value) => {
  const normalized = String(value ?? "").trim().toLowerCase();
  const genders = {
    m: "MALE",
    male: "MALE",
    f: "FEMALE",
    female: "FEMALE",
    other: "OTHER",
  };
  return genders[normalized] ?? null;
};

export const parseImportedDate = (value) => {
  let date;
  if (value instanceof Date) {
    date = new Date(value.getTime());
  } else if (typeof value === "number" && Number.isFinite(value)) {
    date = new Date(Date.UTC(1899, 11, 30) + value * 24 * 60 * 60 * 1000);
  } else if (typeof value === "string" && value.trim()) {
    const text = value.trim();
    date = new Date(text);
    if (/^\d{4}-\d{2}-\d{2}$/.test(text) &&
        (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text)) {
      return null;
    }
  } else {
    return null;
  }

  if (Number.isNaN(date.getTime())) return null;
  const age = (Date.now() - date.getTime()) / (1000 * 60 * 60 * 24 * 365.25);
  return age >= 3 && age <= 25 ? date : null;
};

export const getImportRowError = (err) => {
  if (err?.code === "P2002") return "A record with this unique value already exists.";
  if (err?.code === "P2003") return "A referenced record is invalid.";
  return "Could not import this row. Check the values and try again.";
};
