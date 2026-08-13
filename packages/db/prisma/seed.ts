import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding LinguaLoop…");

  const passwordHash = await bcrypt.hash("password123", 10);

  const org = await prisma.organization.upsert({
    where: { id: "org-morning" },
    update: {},
    create: { id: "org-morning", name: "Morning Language Academy", ownerId: null },
  });

  const teacher = await prisma.user.upsert({
    where: { email: "nancy@lingualoop.dev" },
    update: {},
    create: {
      email: "nancy@lingualoop.dev",
      passwordHash,
      name: "Nancy Okafor",
      role: "teacher",
      nativeLanguage: "English",
    },
  });

  const student = await prisma.user.upsert({
    where: { email: "ahmed@lingualoop.dev" },
    update: {},
    create: {
      email: "ahmed@lingualoop.dev",
      passwordHash,
      name: "Ahmed K.",
      role: "learner",
      nativeLanguage: "Arabic",
      targetExam: "IELTS",
      targetScore: "6.5",
      targetDate: new Date("2026-12-15"),
    },
  });

  const admin = await prisma.user.upsert({
    where: { email: "admin@lingualoop.dev" },
    update: {},
    create: {
      email: "admin@lingualoop.dev",
      passwordHash,
      name: "Platform Admin",
      role: "admin",
      nativeLanguage: "English",
    },
  });

  const klass = await prisma.classGroup.upsert({
    where: { inviteCode: "MORNING24" },
    update: {},
    create: {
      inviteCode: "MORNING24",
      orgId: org.id,
      name: "Morning Cohort",
      defaultLevel: "B1",
      termLabel: "Week 6 of 12",
    },
  });

  await prisma.membership.upsert({
    where: { userId_classGroupId: { userId: student.id, classGroupId: klass.id } },
    update: {},
    create: { userId: student.id, classGroupId: klass.id, role: "learner" },
  });
  await prisma.membership.upsert({
    where: { userId_classGroupId: { userId: teacher.id, classGroupId: klass.id } },
    update: {},
    create: { userId: teacher.id, classGroupId: klass.id, role: "teacher" },
  });
  await prisma.membership.upsert({
    where: { userId_classGroupId: { userId: admin.id, classGroupId: klass.id } },
    update: {},
    create: { userId: admin.id, classGroupId: klass.id, role: "admin" },
  });

  const cefrScheme = await prisma.levelScheme.upsert({
    where: { id: "scheme-cefr" },
    update: {},
    create: {
      id: "scheme-cefr",
      orgId: org.id,
      name: "CEFR",
      levels: JSON.stringify(["A1", "A2", "B1", "B2", "C1", "C2"]),
      perSkill: false,
      levelsBySkill: "{}",
      isDefault: true,
    },
  });
  await prisma.levelScheme.upsert({
    where: { id: "scheme-simple" },
    update: {},
    create: {
      id: "scheme-simple",
      orgId: org.id,
      name: "Simple",
      levels: JSON.stringify(["Beginner", "Elementary", "Intermediate", "Advanced", "Fluent"]),
      perSkill: false,
      levelsBySkill: "{}",
      isDefault: false,
    },
  });
  await prisma.classGroup.update({
    where: { id: klass.id },
    data: { levelSchemeId: cefrScheme.id },
  });

  const lesson = await prisma.lesson.upsert({
    where: { id: "lesson-cashless" },
    update: {},
    create: {
      id: "lesson-cashless",
      orgId: org.id,
      authorId: teacher.id,
      classGroupId: klass.id,
      title: "The Cashless Future",
      description: "Money is going digital — listening practice, key vocabulary and a short quiz.",
      objective: "Understand a short talk about cashless payments and use new collocations in writing.",
      cefrLevel: "B1",
      skills: JSON.stringify(["Reading", "Listening"]),
      status: "published",
    },
  });

  const itemSpecs: Array<{ aspect: string; fields: Record<string, string>; skill: string }> = [
    { aspect: "Vocabulary", fields: { f1: "cashless", f2: "without physical money", f3: "Shops are going cashless." }, skill: "Reading" },
    { aspect: "Vocabulary", fields: { f1: "digital wallet", f2: "app that stores cards and money", f3: "She pays by digital wallet." }, skill: "Reading" },
    { aspect: "Phrasal verb", fields: { f1: "phase", f2: "up", f3: "gradually stop using", f4: "They phased out cash." }, skill: "Speaking" },
    { aspect: "Preposition", fields: { f1: "rely", f2: "ON", f3: "depend on", f4: "Older people rely on cash." }, skill: "Writing" },
    { aspect: "Grammar", fields: { f1: "Present perfect for recent change", f2: "for changes that connect to now", f3: "Shops have gone cashless." }, skill: "Writing" },
  ];
  await prisma.lessonItem.deleteMany({ where: { lessonId: lesson.id } });
  for (const [i, spec] of itemSpecs.entries()) {
    await prisma.lessonItem.create({
      data: {
        lessonId: lesson.id,
        aspect: spec.aspect,
        fields: JSON.stringify(spec.fields),
        cefrLevel: "B1",
        skill: spec.skill,
        sortOrder: i,
      },
    });
  }

  const test = await prisma.test.upsert({
    where: { id: "test-vocab-cashless" },
    update: {},
    create: {
      id: "test-vocab-cashless",
      orgId: org.id,
      authorId: teacher.id,
      title: "Vocabulary Quiz — The Cashless Future",
      instructions: "Read each question carefully. You can review answers before submitting.",
      cefrLevel: "B1",
      timeLimitMin: 10,
      status: "published",
    },
  });
  await prisma.question.deleteMany({ where: { testId: test.id } });
  await prisma.question.create({
    data: {
      testId: test.id,
      type: "mcq",
      prompt: "Many shops have ___ out cash.",
      options: JSON.stringify(["phased", "phases", "phasing", "phasedly"]),
      answer: "phased",
      skill: "Reading",
      cefrLevel: "B1",
      points: 1,
      sortOrder: 0,
    },
  });
  await prisma.question.create({
    data: {
      testId: test.id,
      type: "gapFill",
      prompt: "She pays by ___ wallet on her phone.",
      answer: "digital",
      skill: "Listening",
      cefrLevel: "B1",
      points: 2,
      sortOrder: 1,
    },
  });
  await prisma.testAssignment.upsert({
    where: { id: "ta-vocab-1" },
    update: {},
    create: {
      id: "ta-vocab-1",
      testId: test.id,
      lessonId: lesson.id,
      classGroupId: klass.id,
      dueDate: new Date("2026-08-14"),
      attemptsAllowed: 1,
    },
  });

  console.log("Seeded: org, teacher (nancy@lingualoop.dev / password123), student (ahmed@lingualoop.dev / password123), admin (admin@lingualoop.dev / password123), class MORNING24, lesson, test.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
