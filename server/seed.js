import { PrismaClient } from "@prisma/client";
import { CBC_CURRICULUM } from "./src/data/cbcCurriculum.js";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding CBC curriculum (idempotent)...\n");

  let areasAdded = 0;
  let strandsAdded = 0;
  let subStrandsAdded = 0;

  for (const area of CBC_CURRICULUM) {
    let learningArea = await prisma.learningArea.findFirst({
      where: { name: area.name, grade: area.grade },
    });
    if (!learningArea) {
      learningArea = await prisma.learningArea.create({
        data: { name: area.name, grade: area.grade },
      });
      areasAdded += 1;
    }

    for (const strand of area.strands) {
      let existingStrand = await prisma.strand.findFirst({
        where: { name: strand.name, learningAreaId: learningArea.id },
      });
      if (!existingStrand) {
        existingStrand = await prisma.strand.create({
          data: { name: strand.name, learningAreaId: learningArea.id },
        });
        strandsAdded += 1;
      }

      for (const subStrandName of strand.subStrands) {
        const existingSubStrand = await prisma.subStrand.findFirst({
          where: { name: subStrandName, strandId: existingStrand.id },
        });
        if (!existingSubStrand) {
          await prisma.subStrand.create({
            data: { name: subStrandName, strandId: existingStrand.id },
          });
          subStrandsAdded += 1;
        }
      }
    }
  }

  console.log(
    `CBC curriculum ready (${areasAdded} learning areas, ${strandsAdded} strands, ${subStrandsAdded} sub-strands added).`
  );
}

main()
  .catch((e) => {
    console.error("Seed failed:", e.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
