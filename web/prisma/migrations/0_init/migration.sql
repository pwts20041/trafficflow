-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('OWNER', 'ADMIN', 'ENGINEER', 'ANALYST', 'REVIEWER', 'CLIENT_VIEWER');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "DevelopmentType" AS ENUM ('RESIDENTIAL', 'OFFICE', 'RETAIL', 'INDUSTRIAL', 'MIXED_USE');

-- CreateEnum
CREATE TYPE "ReportType" AS ENUM ('TRAFFIC_IMPACT_STUDY', 'TRANSPORTATION_IMPACT_ASSESSMENT', 'TRANSPORTATION_MOBILITY_PLAN', 'PARKING_STUDY', 'TRAFFIC_AND_PARKING_STUDY', 'TRANSPORTATION_ADDENDUM', 'MUNICIPAL_COMMENT_RESPONSE');

-- CreateEnum
CREATE TYPE "IntersectionType" AS ENUM ('SIGNALIZED', 'UNSIGNALIZED', 'ROUNDABOUT', 'T_INTERSECTION', 'FOUR_LEG');

-- CreateEnum
CREATE TYPE "VideoStatus" AS ENUM ('UPLOADING', 'UPLOADED', 'PROCESSING', 'PROCESSED', 'FAILED');

-- CreateEnum
CREATE TYPE "VideoSourceType" AS ENUM ('UPLOAD', 'VENDOR', 'MOBILE', 'CCTV');

-- CreateEnum
CREATE TYPE "ProcessingJobStatus" AS ENUM ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('PENDING', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'LOCKED');

-- CreateEnum
CREATE TYPE "ExportFormat" AS ENUM ('EXCEL', 'PDF', 'PNG', 'SVG', 'WORD', 'JSON');

-- CreateEnum
CREATE TYPE "ExportType" AS ENUM ('TMC_EXCEL', 'TMC_EXCEL_COMBINED', 'COUNT_SUMMARY_PDF', 'QA_REPORT', 'MOVEMENT_DIAGRAM', 'TRAFFIC_STUDY_DRAFT', 'APPENDIX_PACKAGE', 'COMMENT_RESPONSE', 'SYNCHRO', 'SIDRA', 'HCS');

-- CreateEnum
CREATE TYPE "VehicleClass" AS ENUM ('PASSENGER_CAR', 'SUV_PICKUP', 'VAN', 'SINGLE_UNIT_TRUCK', 'TRACTOR_TRAILER', 'BUS', 'MOTORCYCLE', 'BICYCLE', 'PEDESTRIAN', 'EMERGENCY', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "MovementType" AS ENUM ('NB_LEFT', 'NB_THROUGH', 'NB_RIGHT', 'SB_LEFT', 'SB_THROUGH', 'SB_RIGHT', 'EB_LEFT', 'EB_THROUGH', 'EB_RIGHT', 'WB_LEFT', 'WB_THROUGH', 'WB_RIGHT', 'U_TURN', 'PED_CROSSING', 'BIKE_CROSSING');

-- CreateEnum
CREATE TYPE "QaFlagType" AS ENUM ('HEAVY_RAIN', 'SNOW', 'FOG', 'NIGHT_VIDEO', 'CAMERA_SHAKE', 'LENS_OBSTRUCTION', 'GLARE', 'OCCLUSION', 'CONGESTION', 'PEDESTRIAN_CROWDING', 'CONSTRUCTION_VEHICLES', 'LANE_CLOSURE', 'UNCLEAR_LANE_MARKING', 'LOW_FRAME_RATE', 'POOR_CAMERA_ANGLE', 'PARTIAL_VISIBILITY');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'APPROVED', 'LOCKED');

-- CreateEnum
CREATE TYPE "CommentStatus" AS ENUM ('OPEN', 'DRAFT_RESPONSE', 'RESPONDED', 'CLOSED');

-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "billingEmail" TEXT,
    "plan" TEXT NOT NULL DEFAULT 'internal',
    "monthlyFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "videoHourLimit" DOUBLE PRECISION,
    "aiModelPreset" TEXT NOT NULL DEFAULT 'auto',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserInvite" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'ANALYST',
    "token" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "invitedById" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserInvite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'ANALYST',
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "suspendedAt" TIMESTAMP(3),
    "termsAcceptedAt" TIMESTAMP(3),
    "sessionVersion" INTEGER NOT NULL DEFAULT 0,
    "organizationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PasswordResetToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Municipality" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "province" TEXT NOT NULL DEFAULT 'Ontario',
    "reportTypes" TEXT[],
    "requiredStudyPeriods" JSONB,
    "countAgeRules" JSONB,
    "requiredModes" TEXT[],
    "reportSections" JSONB,
    "parkingRequirements" JSONB,
    "activeTransportReqs" JSONB,
    "transitRequirements" JSONB,
    "horizonYearAssumptions" JSONB,
    "growthRateAssumptions" JSONB,
    "submissionChecklist" JSONB,
    "disclaimer" TEXT NOT NULL DEFAULT 'Based on configured municipal Terms of Reference. Engineer must verify before submission.',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Municipality_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Project" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "clientName" TEXT NOT NULL,
    "siteAddress" TEXT NOT NULL,
    "municipalityId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "developmentType" "DevelopmentType" NOT NULL,
    "residentialUnits" INTEGER,
    "commercialGfa" DOUBLE PRECISION,
    "industrialGfa" DOUBLE PRECISION,
    "officeGfa" DOUBLE PRECISION,
    "reportType" "ReportType" NOT NULL,
    "countDates" TIMESTAMP(3)[],
    "assignedEngineerId" TEXT,
    "assignedAnalystId" TEXT,
    "reviewStatus" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
    "lockedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Intersection" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "intersectionType" "IntersectionType" NOT NULL DEFAULT 'FOUR_LEG',
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "configuration" JSONB,
    "entryZones" JSONB,
    "exitZones" JSONB,
    "laneConfig" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Intersection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Video" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "intersectionId" TEXT NOT NULL,
    "originalKey" TEXT NOT NULL,
    "reviewKey" TEXT,
    "filename" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "fileSize" BIGINT NOT NULL,
    "durationSeconds" DOUBLE PRECISION,
    "cameraDirection" TEXT,
    "recordingStart" TIMESTAMP(3) NOT NULL,
    "recordingEnd" TIMESTAMP(3) NOT NULL,
    "countDate" TIMESTAMP(3) NOT NULL,
    "weather" TEXT,
    "roadCondition" TEXT,
    "schoolZoneNearby" BOOLEAN NOT NULL DEFAULT false,
    "constructionNearby" BOOLEAN NOT NULL DEFAULT false,
    "gpsLat" DOUBLE PRECISION,
    "gpsLng" DOUBLE PRECISION,
    "setupPhotoKey" TEXT,
    "setupAttestedAt" TIMESTAMP(3),
    "setupGpsLat" DOUBLE PRECISION,
    "setupGpsLng" DOUBLE PRECISION,
    "fileContentHash" TEXT,
    "mediaCreatedAt" TIMESTAMP(3),
    "integrityWarnings" JSONB,
    "frameRate" DOUBLE PRECISION,
    "mediaStartOffsetSeconds" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "studyPeriodType" TEXT,
    "uploadBatchId" TEXT,
    "vendorName" TEXT,
    "sourceType" "VideoSourceType" NOT NULL DEFAULT 'UPLOAD',
    "countsFromSimulation" BOOLEAN NOT NULL DEFAULT false,
    "status" "VideoStatus" NOT NULL DEFAULT 'UPLOADING',
    "aiConfidence" DOUBLE PRECISION,
    "reviewStatus" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
    "engineerApproved" BOOLEAN NOT NULL DEFAULT false,
    "approvedAt" TIMESTAMP(3),
    "approvedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Video_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VideoSegment" (
    "id" TEXT NOT NULL,
    "videoId" TEXT NOT NULL,
    "startTime" DOUBLE PRECISION NOT NULL,
    "endTime" DOUBLE PRECISION NOT NULL,
    "frameKey" TEXT,
    "confidence" DOUBLE PRECISION,
    "needsReview" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VideoSegment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProcessingJob" (
    "id" TEXT NOT NULL,
    "videoId" TEXT NOT NULL,
    "jobType" TEXT NOT NULL,
    "status" "ProcessingJobStatus" NOT NULL DEFAULT 'QUEUED',
    "progress" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "error" TEXT,
    "result" JSONB,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProcessingJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ObjectTrack" (
    "id" TEXT NOT NULL,
    "videoId" TEXT NOT NULL,
    "trackId" INTEGER NOT NULL,
    "vehicleClass" "VehicleClass" NOT NULL,
    "entryZone" TEXT,
    "exitZone" TEXT,
    "movement" "MovementType",
    "startFrame" INTEGER NOT NULL,
    "endFrame" INTEGER NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ObjectTrack_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Detection" (
    "id" TEXT NOT NULL,
    "videoId" TEXT NOT NULL,
    "trackId" TEXT,
    "frameNumber" INTEGER NOT NULL,
    "timestamp" DOUBLE PRECISION NOT NULL,
    "vehicleClass" "VehicleClass" NOT NULL,
    "bboxX" DOUBLE PRECISION NOT NULL,
    "bboxY" DOUBLE PRECISION NOT NULL,
    "bboxW" DOUBLE PRECISION NOT NULL,
    "bboxH" DOUBLE PRECISION NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Detection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CountInterval" (
    "id" TEXT NOT NULL,
    "videoId" TEXT NOT NULL,
    "intersectionId" TEXT NOT NULL,
    "intervalMinutes" INTEGER NOT NULL DEFAULT 15,
    "startTime" TIMESTAMP(3) NOT NULL,
    "endTime" TIMESTAMP(3) NOT NULL,
    "isPeakHour" BOOLEAN NOT NULL DEFAULT false,
    "peakType" TEXT,
    "confidence" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CountInterval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MovementCount" (
    "id" TEXT NOT NULL,
    "videoId" TEXT NOT NULL,
    "intersectionId" TEXT NOT NULL,
    "countIntervalId" TEXT,
    "movement" "MovementType" NOT NULL,
    "vehicleClass" "VehicleClass",
    "aiCount" INTEGER NOT NULL DEFAULT 0,
    "finalCount" INTEGER NOT NULL DEFAULT 0,
    "confidence" DOUBLE PRECISION,
    "reviewStatus" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedById" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MovementCount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QaFlag" (
    "id" TEXT NOT NULL,
    "videoId" TEXT NOT NULL,
    "flagType" "QaFlagType" NOT NULL,
    "startTime" DOUBLE PRECISION,
    "endTime" DOUBLE PRECISION,
    "movement" "MovementType",
    "vehicleClass" "VehicleClass",
    "confidence" DOUBLE PRECISION,
    "reason" TEXT NOT NULL,
    "action" TEXT,
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QaFlag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManualCorrection" (
    "id" TEXT NOT NULL,
    "movementCountId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "previousCount" INTEGER NOT NULL,
    "newCount" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ManualCorrection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Export" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "videoId" TEXT,
    "userId" TEXT NOT NULL,
    "exportType" "ExportType" NOT NULL,
    "format" "ExportFormat" NOT NULL,
    "storageKey" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Export_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Report" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "reportType" "ReportType" NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'DRAFT',
    "storageKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReportSection" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "sectionKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "orderIndex" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReportSection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MunicipalComment" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "commentText" TEXT NOT NULL,
    "sourceDocument" TEXT,
    "status" "CommentStatus" NOT NULL DEFAULT 'OPEN',
    "draftResponse" TEXT,
    "finalResponse" TEXT,
    "dataChecklist" JSONB,
    "missingInfo" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MunicipalComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "projectId" TEXT,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccuracyBenchmark" (
    "id" TEXT NOT NULL,
    "videoId" TEXT NOT NULL,
    "movement" "MovementType" NOT NULL,
    "vehicleClass" "VehicleClass",
    "intervalStart" TIMESTAMP(3) NOT NULL,
    "aiCount" INTEGER NOT NULL,
    "humanCount" INTEGER NOT NULL,
    "accuracy" DOUBLE PRECISION NOT NULL,
    "weather" TEXT,
    "cameraAngle" TEXT,
    "intersectionType" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccuracyBenchmark_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UserInvite_token_key" ON "UserInvite"("token");

-- CreateIndex
CREATE UNIQUE INDEX "UserInvite_organizationId_email_key" ON "UserInvite"("organizationId", "email");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "PasswordResetToken_token_key" ON "PasswordResetToken"("token");

-- CreateIndex
CREATE INDEX "PasswordResetToken_userId_idx" ON "PasswordResetToken"("userId");

-- AddForeignKey
ALTER TABLE "UserInvite" ADD CONSTRAINT "UserInvite_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PasswordResetToken" ADD CONSTRAINT "PasswordResetToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_municipalityId_fkey" FOREIGN KEY ("municipalityId") REFERENCES "Municipality"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_assignedEngineerId_fkey" FOREIGN KEY ("assignedEngineerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_assignedAnalystId_fkey" FOREIGN KEY ("assignedAnalystId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Intersection" ADD CONSTRAINT "Intersection_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Video" ADD CONSTRAINT "Video_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Video" ADD CONSTRAINT "Video_intersectionId_fkey" FOREIGN KEY ("intersectionId") REFERENCES "Intersection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoSegment" ADD CONSTRAINT "VideoSegment_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "Video"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcessingJob" ADD CONSTRAINT "ProcessingJob_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "Video"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ObjectTrack" ADD CONSTRAINT "ObjectTrack_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "Video"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Detection" ADD CONSTRAINT "Detection_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "Video"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Detection" ADD CONSTRAINT "Detection_trackId_fkey" FOREIGN KEY ("trackId") REFERENCES "ObjectTrack"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CountInterval" ADD CONSTRAINT "CountInterval_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "Video"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CountInterval" ADD CONSTRAINT "CountInterval_intersectionId_fkey" FOREIGN KEY ("intersectionId") REFERENCES "Intersection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovementCount" ADD CONSTRAINT "MovementCount_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "Video"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovementCount" ADD CONSTRAINT "MovementCount_intersectionId_fkey" FOREIGN KEY ("intersectionId") REFERENCES "Intersection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovementCount" ADD CONSTRAINT "MovementCount_countIntervalId_fkey" FOREIGN KEY ("countIntervalId") REFERENCES "CountInterval"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovementCount" ADD CONSTRAINT "MovementCount_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovementCount" ADD CONSTRAINT "MovementCount_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QaFlag" ADD CONSTRAINT "QaFlag_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "Video"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManualCorrection" ADD CONSTRAINT "ManualCorrection_movementCountId_fkey" FOREIGN KEY ("movementCountId") REFERENCES "MovementCount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManualCorrection" ADD CONSTRAINT "ManualCorrection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Export" ADD CONSTRAINT "Export_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Export" ADD CONSTRAINT "Export_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "Video"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Export" ADD CONSTRAINT "Export_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportSection" ADD CONSTRAINT "ReportSection_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MunicipalComment" ADD CONSTRAINT "MunicipalComment_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

