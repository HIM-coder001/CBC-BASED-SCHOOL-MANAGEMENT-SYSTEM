import { PrismaClient } from "@prisma/client";
import { syncCurriculumCatalog } from "./src/utils/cbcCatalog.js";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding CBC curriculum (idempotent, Pre-Primary to Senior School)...\n");

  const summary = await syncCurriculumCatalog(prisma);

  console.log(
    `CBC curriculum ready (${summary.areasAdded} learning areas, ${summary.strandsAdded} strands, ${summary.subStrandsAdded} sub-strands added; ${summary.areasUpdated} areas updated; ${summary.totalAreas} total areas).`
  );
}

main()
  .catch((e) => {
    console.error("Seed failed:", e.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
