import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const projects = await prisma.project.findMany({
    include: { intersections: true },
  });

  for (const project of projects) {
    if (project.intersections.length === 0) {
      await prisma.intersection.create({
        data: {
          projectId: project.id,
          name: 'Main Study Intersection',
          intersectionType: 'FOUR_LEG',
        },
      });
      console.log(`Added default intersection to: ${project.name}`);
    }
  }
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
