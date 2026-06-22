import bcrypt from 'bcryptjs';
import { PrismaClient, UserRole, ReportType } from '@prisma/client';

const prisma = new PrismaClient();

const ONTARIO_MUNICIPALITIES: Array<{
  name: string;
  region: string;
  overrides?: Record<string, unknown>;
}> = [
  {
    name: 'Toronto',
    region: 'Toronto',
    overrides: {
      requiredStudyPeriods: { amPeak: '7:30-9:30', pmPeak: '16:00-18:30', saturdayPeak: '13:00-15:00' },
      countAgeRules: { maxAgeMonths: 24, preferredAgeMonths: 12 },
      submissionChecklist: [
        'TTS / TIS scope aligned with City of Toronto Terms of Reference',
        'Source video reference and count methodology documented',
        'AM and PM peak hour counts (minimum 2 hours each)',
        'Weather, road condition, and camera bearing recorded',
        'Intersection geometry and lane configuration verified',
        '15-minute TMC with UTDF-compatible movement codes',
        'Pedestrian and cyclist counts at conflict points where applicable',
        'Heavy vehicle classification included',
        'AI confidence and manual review documented',
        'P.Eng. verification and professional stamp on study',
        'Trip generation per ITE (latest) with Ontario-specific adjustments noted',
        'Audit trail complete',
      ],
    },
  },
  {
    name: 'York Region',
    region: 'York',
    overrides: {
      submissionChecklist: [
        'York Region Transportation Master Plan alignment noted',
        'Source video reference attached',
        'Count date within 12 months (24 max) of submission',
        'AM/PM peak and Saturday peak where retail context',
        'Weather and field conditions documented',
        'Active transportation counts per Regional ToR',
        'Manual review and P.Eng. approval obtained',
      ],
    },
  },
  { name: 'Richmond Hill', region: 'York' },
  { name: 'Markham', region: 'York' },
  { name: 'Vaughan', region: 'York' },
  { name: 'Mississauga', region: 'Peel' },
  { name: 'Brampton', region: 'Peel' },
  { name: 'Milton', region: 'Halton' },
  { name: 'King Township', region: 'York' },
  { name: 'Durham Region', region: 'Durham' },
  { name: 'Peel Region', region: 'Peel' },
  { name: 'Halton Region', region: 'Halton' },
];

const DEFAULT_CHECKLIST = [
  'Source video reference attached',
  'Count date and time documented (24-hour clock)',
  'Weather and road conditions recorded',
  'Camera bearing / approach documented',
  'Intersection configuration verified',
  '15-minute TMC intervals per OTM Book 12',
  'AM and PM peak hour coverage',
  'AI confidence scores included',
  'Manual QA review completed',
  'P.Eng. engineer approval obtained',
  'Audit trail complete',
];

async function main() {
  const seedDemo = process.env.SEED_DEMO === 'true';

  if (seedDemo) {
    const org = await prisma.organization.upsert({
      where: { id: 'demo-org' },
      update: {},
      create: {
        id: 'demo-org',
        name: 'Demo Traffic Engineering Inc.',
        billingEmail: 'billing@demo-traffic.ca',
        plan: 'internal',
        videoHourLimit: 500,
      },
    });

    const passwordHash = await bcrypt.hash('demo1234', 12);

    const users = [
      { email: 'owner@demo-traffic.ca', name: 'Alex Owner', role: 'OWNER' as UserRole },
      { email: 'engineer@demo-traffic.ca', name: 'Jordan Engineer, P.Eng.', role: 'ENGINEER' as UserRole },
    { email: 'analyst@demo-traffic.ca', name: 'Sam Analyst', role: 'ANALYST' as UserRole },
    { email: 'client@demo-traffic.ca', name: 'Client Viewer', role: 'CLIENT_VIEWER' as UserRole },
  ];

  for (const u of users) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: { name: u.name },
      create: {
        email: u.email,
        name: u.name,
        role: u.role,
        passwordHash,
        organizationId: org.id,
      },
    });
  }
  }

  for (const m of ONTARIO_MUNICIPALITIES) {
    const base = {
      region: m.region,
      province: 'Ontario',
      reportTypes: Object.values(ReportType),
      requiredStudyPeriods: {
        amPeak: '7:00-9:00',
        pmPeak: '16:00-18:00',
        saturdayPeak: '12:00-14:00',
      },
      countAgeRules: { maxAgeMonths: 24, preferredAgeMonths: 12 },
      requiredModes: ['vehicular', 'pedestrian', 'bicycle'],
      reportSections: {
        required: [
          'Executive Summary',
          'Introduction and Study Purpose',
          'Site and Study Area Context',
          'Existing Transportation Network',
          'Existing Traffic Conditions and Count Methodology',
          'Existing Traffic Volumes and Peak Hour Analysis',
          'Proposed Development',
          'Trip Generation and Distribution',
          'Future Conditions Analysis',
          'Conclusions and Recommendations',
          'Appendices — Count Sheets and QA Record',
        ],
      },
      parkingRequirements: { minSpaces: true, loadingZones: true, bicycleParking: true },
      activeTransportReqs: { pedCounts: true, bikeCounts: true },
      transitRequirements: { nearbyRoutes: true, ttcYrtMit: true },
      horizonYearAssumptions: { background: 5, future: 10, openingYear: true },
      growthRateAssumptions: { default: 0.02 },
      submissionChecklist: DEFAULT_CHECKLIST,
      disclaimer:
        'Configured per Ontario municipal Terms of Reference. OTM Book 12 applies. P.Eng. verification required before submission.',
    };

    const data = { ...base, ...(m.overrides || {}), name: m.name };

    const existing = await prisma.municipality.findFirst({ where: { name: m.name } });
    if (existing) {
      await prisma.municipality.update({ where: { id: existing.id }, data });
    } else {
      await prisma.municipality.create({
        data: {
          name: m.name,
          region: data.region,
          province: data.province,
          reportTypes: data.reportTypes,
          requiredStudyPeriods: data.requiredStudyPeriods,
          countAgeRules: data.countAgeRules,
          requiredModes: data.requiredModes,
          reportSections: data.reportSections,
          parkingRequirements: data.parkingRequirements,
          activeTransportReqs: data.activeTransportReqs,
          transitRequirements: data.transitRequirements,
          horizonYearAssumptions: data.horizonYearAssumptions,
          growthRateAssumptions: data.growthRateAssumptions,
          submissionChecklist: data.submissionChecklist,
          disclaimer: data.disclaimer,
        },
      });
    }
  }

  console.log(
    seedDemo
      ? 'Seed complete. Demo org created — set SEED_DEMO=false in production.'
      : 'Seed complete (municipalities only). Set SEED_DEMO=true for local demo users.'
  );
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
