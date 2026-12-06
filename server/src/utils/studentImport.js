const normalizeLabel = (value) => String(value ?? "")
  .normalize("NFKC")
  .trim()
  .toLowerCase()
  .replace(/[^a-z0-9]/g, "");

export const normalizeImportHeader = (value) => normalizeLabel(value);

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
