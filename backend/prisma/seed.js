const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

async function main() {
  const bcrypt = require("bcryptjs");
  const passwordHash = await bcrypt.hash("Patricks@poly123", 10);

  console.log("Seeding database...");

  // Admins (upsert — keeps existing rows, sets known local password)
  for (const [email, name] of [
    ["admin@magombo.church", "Church Admin"],
    ["kulinjipatricks@gmail.com", "Kulini Patricks"],
  ]) {
    await prisma.admin.upsert({
      where: { email },
      update: { passwordHash },
      create: { email, passwordHash, name },
    });
  }

  // Clear existing data (dev only — order matters due to foreign keys)
  await prisma.groupComment.deleteMany();
  await prisma.groupPost.deleteMany();
  await prisma.groupMembership.deleteMany();
  await prisma.smallGroup.deleteMany();
  await prisma.announcement.deleteMany();
  await prisma.prayerRequest.deleteMany();
  await prisma.testimony.deleteMany();
  await prisma.liveSession.deleteMany();
  await prisma.donation.deleteMany();
  await prisma.preaching.deleteMany();
  await prisma.sermon.deleteMany();
  await prisma.preacher.deleteMany();
  await prisma.appDevice.deleteMany();

  // ---- Preachers (one of each approval state) ----
  const approved = await prisma.preacher.create({
    data: {
      deviceId: "seed-device-pastor-1",
      name: "Rev. J. Banda",
      position: "Senior Pastor",
      status: "APPROVED",
    },
  });
  await prisma.preacher.create({
    data: {
      deviceId: "seed-device-pastor-2",
      name: "Rev. M. Phiri",
      position: "Youth Pastor",
      status: "PENDING",
    },
  });
  await prisma.preacher.create({
    data: {
      deviceId: "seed-device-pastor-3",
      name: "Deacon S. Nyirenda",
      position: "Deacon",
      status: "REJECTED",
    },
  });

  // ---- Sermons with parts ----
  const sermon1 = await prisma.sermon.create({
    data: {
      preacherId: approved.id,
      theme: "Faith That Moves Mountains",
      series: "Faith Series",
      preachings: {
        create: [
          {
            partNumber: 1,
            dateRecorded: new Date("2026-11-08T09:00:00Z"),
            durationSeconds: 2520,
            audioUrl: "https://example.com/audio/faith-part1.mp3",
            playCount: 42,
          },
          {
            partNumber: 2,
            dateRecorded: new Date("2026-11-15T09:00:00Z"),
            durationSeconds: 2280,
            audioUrl: "https://example.com/audio/faith-part2.mp3",
            playCount: 31,
          },
        ],
      },
    },
  });
  await prisma.sermon.create({
    data: {
      preacherId: approved.id,
      theme: "The Power of Prayer",
      series: "Prayer Month",
      preachings: {
        create: [
          {
            partNumber: 1,
            dateRecorded: new Date("2026-12-06T09:00:00Z"),
            durationSeconds: 3180,
            audioUrl: "https://example.com/audio/prayer-part1.mp3",
            playCount: 17,
          },
        ],
      },
    },
  });

  // ---- Donations (varied categories/dates for the dashboard) ----
  const donationSeeds = [
    [15000, "TITHE", "AIRTEL_MONEY", "SUCCESS", 2],
    [5000, "OFFERING", "TNM_MONEY", "SUCCESS", 5],
    [100000, "BUILDING_FUND", "AIRTEL_MONEY", "SUCCESS", 9],
    [7500, "MISSIONS", "TNM_MONEY", "SUCCESS", 12],
    [3000, "THANKSGIVING", "AIRTEL_MONEY", "SUCCESS", 1],
    [2000, "OFFERING", "TNM_MONEY", "FAILED", 3],
  ];
  for (const [amount, category, method, status, daysAgo] of donationSeeds) {
    await prisma.donation.create({
      data: {
        amount,
        category,
        method,
        status,
        reference: `SEED-${category}-${daysAgo}`,
        donorFirstName: "Seed",
        donorLastName: "Donor",
        createdAt: new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000),
        ...(status === "FAILED"
          ? { failureReason: "Insufficient balance (seed)" }
          : {}),
      },
    });
  }

  // ---- Announcements ----
  await prisma.announcement.createMany({
    data: [
      {
        preacherId: approved.id,
        title: "Christmas Eve Service",
        body: "Join us on 24 December at 18:00 for a special candlelight service.",
        eventDate: new Date("2026-12-24T16:00:00Z"),
      },
      {
        title: "Youth Camp Registration Open",
        body: "Register with the youth office before 31 January. Fees: MWK 25,000.",
        eventDate: new Date("2027-01-31T00:00:00Z"),
      },
    ],
  });

  // ---- Prayer requests ----
  await prisma.prayerRequest.createMany({
    data: [
      {
        requesterName: "Mary",
        message: "Please pray for my mother's healing.",
        status: "NEW",
        deviceId: "seed-device-member-1",
      },
      {
        isAnonymous: true,
        message: "Pray for a job opportunity this month.",
        status: "NEW",
        deviceId: "seed-device-member-2",
      },
      {
        requesterName: "Peter",
        message: "Thank God for passing my exams.",
        status: "PRAYED_FOR",
        deviceId: "seed-device-member-3",
      },
    ],
  });

  // ---- Testimonies ----
  await prisma.testimony.createMany({
    data: [
      {
        authorName: "Grace",
        message: "God healed my brother after weeks in the hospital.",
        status: "APPROVED",
        deviceId: "seed-device-member-1",
      },
      {
        authorName: "James",
        message: "I got a new job after the church fasted with me.",
        status: "PENDING",
        deviceId: "seed-device-member-2",
      },
    ],
  });

  // ---- Small groups with members, posts, comments ----
  const group = await prisma.smallGroup.create({
    data: {
      name: "Upper Room Cell",
      description: "Tuesday evening fellowship for young professionals.",
      meetingDay: "Tuesday",
      meetingTime: "18:00",
      location: "Church Hall B",
      leaderName: "Rev. J. Banda",
    },
  });
  await prisma.groupMembership.createMany({
    data: [
      { groupId: group.id, deviceId: "seed-device-member-1", memberName: "Mary" },
      { groupId: group.id, deviceId: "seed-device-member-2", memberName: "Peter" },
    ],
  });
  const post = await prisma.groupPost.create({
    data: {
      groupId: group.id,
      deviceId: "seed-device-member-1",
      authorName: "Mary",
      message: "Don't forget we meet at 6pm tomorrow!",
    },
  });
  await prisma.groupComment.create({
    data: {
      postId: post.id,
      deviceId: "seed-device-member-2",
      authorName: "Peter",
      message: "I'll be there.",
    },
  });
  await prisma.smallGroup.create({
    data: {
      name: "Women's Fellowship",
      description: "Monthly women's meeting and prayer.",
      meetingDay: "Saturday",
      meetingTime: "09:00",
      location: "Main Sanctuary",
      leaderName: "Sis. E. Kamanga",
    },
  });

  // ---- Past live session (ENDED so no fake Live Now banner) ----
  await prisma.liveSession.create({
    data: {
      preacherId: approved.id,
      title: "Sunday Service — Faith That Moves Mountains",
      status: "ENDED",
      startedAt: new Date("2026-12-13T07:00:00Z"),
      endedAt: new Date("2026-12-13T09:30:00Z"),
      facebookVideoUrl: "https://www.facebook.com/video",
    },
  });

  // ---- App devices (what the App Users page reads) ----
  const extraDevices = Array.from({ length: 45 }, (_, i) => ({
    deviceId: `seed-device-member-${String(i + 10).padStart(3, "0")}`,
    firstSeen: daysAgo(30 - (i % 28)),
    lastSeen: daysAgo(i % 10),
  }));
  await prisma.appDevice.createMany({
    data: [
      { deviceId: "seed-device-pastor-1", firstSeen: daysAgo(30), lastSeen: new Date() },
      { deviceId: "seed-device-pastor-2", firstSeen: daysAgo(10), lastSeen: daysAgo(2) },
      { deviceId: "seed-device-member-1", firstSeen: daysAgo(20), lastSeen: new Date() },
      { deviceId: "seed-device-member-2", firstSeen: daysAgo(7), lastSeen: daysAgo(1) },
      { deviceId: "seed-device-member-3", firstSeen: daysAgo(3), lastSeen: daysAgo(3) },
      ...extraDevices,
    ],
  });

  const counts = await Promise.all([
    prisma.admin.count(),
    prisma.preacher.count(),
    prisma.sermon.count(),
    prisma.preaching.count(),
    prisma.donation.count(),
    prisma.announcement.count(),
    prisma.prayerRequest.count(),
    prisma.testimony.count(),
    prisma.smallGroup.count(),
    prisma.appDevice.count(),
  ]);
  console.log("Seed complete:", {
    admins: counts[0],
    preachers: counts[1],
    sermons: counts[2],
    preachings: counts[3],
    donations: counts[4],
    announcements: counts[5],
    prayerRequests: counts[6],
    testimonies: counts[7],
    smallGroups: counts[8],
    appDevices: counts[9],
  });
  console.log("Portal login: admin@magombo.church / Patricks@poly123");
}

function daysAgo(n) {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000);
}

main()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
