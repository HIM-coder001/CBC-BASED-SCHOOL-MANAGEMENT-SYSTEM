import prisma from "../../prisma/client.js";
import { CBC_CURRICULUM, CBC_LEGACY_NAME_ALIASES } from "../data/cbcCurriculum.js";
import { bandForGrade, normalizeGrade, normalizePathway } from "../data/cbcLevels.js";

export const normalizeCatalogName = (value) =>
  String(value ?? "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const catalogKey = (grade, name) => `${normalizeGrade(grade)}|${normalizeCatalogName(name)}`;

/**
 * Idempotently loads the full CBC catalog (PP1–Grade 12) into the database.
 * Existing areas are matched by normalized grade + name (including legacy
 * aliases) so their IDs, assessments and custom edits are preserved.
 */
export const syncCurriculumCatalog = async (db = prisma) => {
  const existing = await db.learningArea.findMany({
    include: { strands: { include: { subStrands: true } } },
  });

  const byKey = new Map();
  for (const area of existing) {
    const key = catalogKey(area.grade, area.name);
    if (!byKey.has(key)) byKey.set(key, area);
  }

  const summary = {
    catalogAreas: CBC_CURRICULUM.length,
    areasAdded: 0,
    areasUpdated: 0,
    strandsAdded: 0,
    subStrandsAdded: 0,
  };

  for (const catalogArea of CBC_CURRICULUM) {
    const grade = normalizeGrade(catalogArea.grade);
    const level = bandForGrade(grade)?.key ?? catalogArea.level ?? null;
    const pathway = level === "SENIOR_SCHOOL" ? normalizePathway(catalogArea.pathway) : null;
    const canonicalKey = catalogKey(grade, catalogArea.name);

    let area = byKey.get(canonicalKey);
    if (!area) {
      for (const alias of CBC_LEGACY_NAME_ALIASES[catalogArea.name] ?? []) {
        const aliasKey = catalogKey(grade, alias);
        if (byKey.has(aliasKey)) {
          area = byKey.get(aliasKey);
          byKey.delete(aliasKey);
          break;
        }
      }
    }

    if (!area) {
      const strands = catalogArea.strands.map((strand) => ({
        name: strand.name,
        ...(strand.subStrands?.length
          ? { subStrands: { create: strand.subStrands.map((name) => ({ name })) } }
          : {}),
      }));
      const created = await db.learningArea.create({
        data: {
          name: catalogArea.name,
          grade,
          level,
          pathway,
          ...(strands.length ? { strands: { create: strands } } : {}),
        },
        include: { strands: { include: { subStrands: true } } },
      });
      byKey.set(canonicalKey, created);
      summary.areasAdded += 1;
      summary.strandsAdded += created.strands.length;
      summary.subStrandsAdded += created.strands.reduce((total, strand) => total + strand.subStrands.length, 0);
      continue;
    }

    const changes = {};
    if (area.name !== catalogArea.name) changes.name = catalogArea.name;
    if (area.grade !== grade) changes.grade = grade;
    if (area.level !== level) changes.level = level;
    if ((area.pathway ?? null) !== pathway) changes.pathway = pathway;
    if (Object.keys(changes).length > 0) {
      await db.learningArea.update({ where: { id: area.id }, data: changes });
      Object.assign(area, changes);
      summary.areasUpdated += 1;
    }
    byKey.set(canonicalKey, area);

    const strandMap = new Map(
      area.strands.map((strand) => [normalizeCatalogName(strand.name), strand])
    );

    for (const catalogStrand of catalogArea.strands) {
      const strandNameKey = normalizeCatalogName(catalogStrand.name);
      const desiredSubs = (catalogStrand.subStrands ?? []).filter(Boolean);
      const existingStrand = strandMap.get(strandNameKey);

      if (!existingStrand) {
        const createdStrand = await db.strand.create({
          data: {
            name: catalogStrand.name,
            learningAreaId: area.id,
            ...(desiredSubs.length
              ? { subStrands: { create: desiredSubs.map((name) => ({ name })) } }
              : {}),
          },
          include: { subStrands: true },
        });
        strandMap.set(strandNameKey, createdStrand);
        summary.strandsAdded += 1;
        summary.subStrandsAdded += createdStrand.subStrands.length;
        continue;
      }

      const existingSubs = new Set(
        existingStrand.subStrands.map((subStrand) => normalizeCatalogName(subStrand.name))
      );
      const missingSubs = [];
      for (const subStrandName of desiredSubs) {
        const subKey = normalizeCatalogName(subStrandName);
        if (!subKey || existingSubs.has(subKey)) continue;
        existingSubs.add(subKey);
        missingSubs.push(subStrandName);
      }
      if (missingSubs.length > 0) {
        await db.subStrand.createMany({
          data: missingSubs.map((name) => ({ name, strandId: existingStrand.id })),
        });
        summary.subStrandsAdded += missingSubs.length;
        existingStrand.subStrands.push(...missingSubs.map((name) => ({ name })));
      }
    }
  }

  summary.totalAreas = await db.learningArea.count();
  return summary;
};
