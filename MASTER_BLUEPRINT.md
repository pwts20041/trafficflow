# TrafficFlow AI — Master Blueprint V1

## 1. Product Mission

TrafficFlow AI is an engineer-reviewed, municipality-compliant AI platform that converts traffic video recordings into validated traffic counts, Turning Movement Count tables, charts, QA evidence, and draft traffic study reports for development applications in Canada.

The platform must never replace a licensed transportation engineer. It must support the engineer by reducing manual counting, spreadsheet work, chart creation, and report drafting.

**Core promise:**

Video → AI Count → QA Review → TMC Excel → Charts → Report Draft → Engineer Approval

## 2. Target Customer

**Primary customer:**

- Traffic engineering consultants
- Transportation planning firms
- Traffic count companies
- Civil engineering firms
- Development consultants

**End users:**

- Transportation engineers
- Traffic analysts
- Count technicians
- Project managers
- Report writers

**End client:**

- Residential developers
- Office developers
- Retail developers
- Industrial developers
- Mixed-use developers

## 3. First Market

Start with Ontario.

**Priority municipalities:**

- Toronto
- York Region
- Richmond Hill
- Markham
- Vaughan
- Mississauga
- Brampton
- Milton
- King Township
- Durham Region
- Peel Region
- Halton Region

**Reason:** Ontario has high development activity, many municipal traffic study requirements, and strong demand for faster development application support.

## 4. Main Business Problem

Traffic studies require accurate data. Many firms still rely on:

- Manual video review
- Human traffic counters
- Excel templates
- Repetitive report writing
- Manual chart preparation
- Manual QA checking
- Manual response to municipal comments

This creates high labour cost, slow turnaround, and quality risk.

TrafficFlow AI solves this by automating the repetitive workflow while keeping human engineering review mandatory.

## 5. Compliance Principle

The platform must be designed around municipality acceptance.

**Do not position as:**

"Fully automated AI traffic report."

**Position as:**

"AI-assisted traffic data collection and transportation study workflow with engineer verification."

**Every output must include:**

- Source video reference
- Count date
- Count time
- Weather condition
- Location
- Camera position
- Intersection configuration
- AI confidence score
- Manual review status
- Engineer approval status
- Audit trail

## 6. Core Modules

### Module 1 — Project Workspace

Each project includes:

- Project name
- Client name
- Site address
- Municipality
- Region
- Development type
- Residential units
- Commercial GFA
- Industrial GFA
- Office GFA
- Study intersections
- Count dates
- Report type
- Assigned engineer
- Assigned analyst

**Supported report types:**

- Traffic Impact Study
- Transportation Impact Assessment
- Transportation Mobility Plan
- Parking Study
- Traffic and Parking Study
- Transportation Addendum
- Municipal Comment Response

### Module 2 — Video Upload

**Users can upload:**

- MP4
- MOV
- AVI
- Drone footage
- Pole camera footage
- Dashcam-style footage
- Intersection camera footage

**System stores:**

- Original video
- Compressed review copy
- Frame samples
- Video metadata
- GPS/camera location if available

**Required upload metadata:**

- Intersection name
- Camera direction
- Recording start time
- Recording end time
- Date
- Weather
- Road condition
- School zone nearby yes/no
- Construction nearby yes/no
- Signalized/unsignalized/roundabout

### Module 3 — Computer Vision Detection

**Recommended MVP model stack:**

- YOLO11 or YOLO26 for MVP detection
- RF-DETR benchmark for higher-accuracy comparison
- ByteTrack or BoT-SORT for tracking
- Custom movement classification engine

**Detected classes:**

- Passenger car
- SUV/pickup
- Van
- Single-unit truck
- Tractor trailer
- Bus
- Motorcycle
- Bicycle
- Pedestrian
- Emergency vehicle
- Unknown vehicle

### Module 4 — Tracking and Movement Classification

The platform must track each object from entry zone to exit zone.

**Required movement outputs:**

- Northbound left
- Northbound through
- Northbound right
- Southbound left
- Southbound through
- Southbound right
- Eastbound left
- Eastbound through
- Eastbound right
- Westbound left
- Westbound through
- Westbound right
- U-turns
- Pedestrian crossings
- Bicycle crossings

**System must support:**

- Four-leg intersections
- T-intersections
- Roundabouts
- Driveway access points
- Site access roads
- Multi-lane approaches
- Exclusive turn lanes
- Shared lanes

### Module 5 — Count Interval Engine

**Default output interval:** 15-minute interval

**Supported outputs:**

- 5-minute
- 10-minute
- 15-minute
- 30-minute
- 60-minute

**Required peak summaries:**

- AM peak hour
- PM peak hour
- Saturday peak hour
- Site peak hour
- School peak hour if applicable

### Module 6 — Quality Assurance Engine

The system must flag low-confidence conditions.

**QA flags:**

- Heavy rain
- Snow
- Fog
- Night video
- Camera shake
- Lens obstruction
- Glare
- Occlusion
- Congestion
- Pedestrian crowding
- Construction vehicles
- Lane closure
- Unclear lane marking
- Low frame rate
- Poor camera angle
- Partial intersection visibility

**QA output:**

- Confidence by time interval
- Confidence by movement
- Confidence by class
- Review-needed clips
- Suggested manual correction

**Example:**

> 7:45–8:00 AM  
> NB-left confidence: 88%  
> Reason: occlusion by truck queue  
> Action: manual review required

### Module 7 — Human Review Console

Engineer or analyst can:

- Watch flagged video segments
- Correct counts
- Approve counts
- Reject counts
- Add notes
- Lock final counts

**The system must preserve:**

- AI original count
- Human correction
- Reviewer name
- Review timestamp
- Reason for correction

### Module 8 — TMC Excel Generator

The system must export municipality-friendly Turning Movement Count spreadsheets.

**Output should include:**

- 15-minute count table
- Hourly summary
- Peak hour factor
- Vehicle classification
- Pedestrian count
- Bicycle count
- Heavy vehicle percentage
- Total intersection volume
- Movement diagram
- QA notes

### Module 9 — Charts and Diagrams

**Generate:**

- Turning movement diagrams
- Peak hour volume diagrams
- Pedestrian crossing diagrams
- Bicycle volume diagrams
- Vehicle classification charts
- Time-of-day volume charts
- Existing traffic volume figures

**Export formats:**

- Excel
- PDF
- PNG
- SVG
- Word-compatible images

### Module 10 — Municipality Rule Engine

The platform must store municipality-specific requirements.

**Each municipality profile should include:**

- Report type name
- Required study periods
- Count age rules
- Required intersections
- Required modes
- Required report sections
- Parking requirements
- Active transportation requirements
- Transit requirements
- Horizon year assumptions
- Growth rate assumptions
- Submission checklist

**Important:** the rule engine should not pretend to be legal authority. It should say:

> "Based on configured municipal Terms of Reference. Engineer must verify before submission."

### Module 11 — Report Generator

The AI report generator should only start after validated counts exist.

**Generated sections:**

- Executive Summary
- Introduction
- Site Context
- Existing Transportation Network
- Existing Traffic Conditions
- Traffic Count Methodology
- Existing Traffic Volumes
- Proposed Development
- Trip Generation
- Trip Distribution
- Trip Assignment
- Future Background Conditions
- Future Total Conditions
- Active Transportation Review
- Parking Review
- Loading Review
- Transportation Demand Management
- Mitigation Measures
- Conclusions and Recommendations
- Appendices

The first version should generate a draft, not a final report.

### Module 12 — Municipal Comment Response Assistant

Upload municipal comments. AI helps draft responses.

**Examples:**

- "Please justify trip generation rate."
- "Please revise study area."
- "Please include pedestrian and cycling volumes."
- "Please update parking supply analysis."
- "Please provide signal warrant review."

**Output:**

- Response letter draft
- Required data checklist
- Missing information list

## 7. MVP Scope

V1 must be small and strong.

**MVP name:** TrafficFlow AI V1 — Video to TMC

**MVP features:**

1. Project creation
2. Video upload
3. Intersection setup
4. Entry/exit zone drawing
5. AI vehicle detection
6. AI object tracking
7. Left/through/right movement count
8. 15-minute TMC table
9. Confidence scoring
10. Manual review and correction
11. Excel export
12. Basic PDF count summary

**Do not build full report generation first.**

**Reason:** If traffic count accuracy is weak, report generation has no value.

## 8. V1 Accuracy Target

| Stage | Target |
|-------|--------|
| Internal test | 90%+ movement accuracy |
| Pilot | 95%+ movement accuracy |
| Commercial (AI + human QA) | 98%+ |

Accuracy must be measured against human-approved count sheets.

**Benchmark method:**

- AI count vs human count
- By movement
- By vehicle class
- By 15-minute interval
- By weather condition
- By camera angle
- By intersection type

## 9. Dataset Requirement

Before serious development, collect:

**Minimum pilot dataset:**

- 50 videos
- 50 approved count sheets
- 10 traffic reports
- 5 municipal comment letters

**Better dataset:**

- 300+ videos
- Different seasons
- Different weather
- Day and night
- Signalized intersections
- Stop-controlled intersections
- Roundabouts
- Site accesses
- Busy urban roads
- Suburban roads

**Each video must be paired with:**

- Final human count
- Intersection layout
- Count date
- Weather
- Camera position
- Report output if available

## 10. Engineering Architecture

**Frontend:**

- Next.js
- TypeScript
- Tailwind
- Map/video annotation UI

**Backend:**

- Python FastAPI for AI processing
- Node/Next.js for web app
- PostgreSQL
- Redis queue
- Object storage for videos
- Background workers

**AI/CV:**

- YOLO11/YOLO26 baseline
- RF-DETR benchmark
- ByteTrack or BoT-SORT
- OpenCV
- PyTorch
- ONNX/TensorRT later

**Storage:**

- DigitalOcean Spaces or S3-compatible storage
- PostgreSQL for structured data
- Separate video processing queue

**Deployment:**

- DigitalOcean first
- GPU worker optional
- CPU workers for report generation
- Future edge processing option

## 11. Data Model

**Core tables:**

- users
- organizations
- projects
- municipalities
- intersections
- videos
- video_segments
- object_tracks
- detections
- movement_counts
- count_intervals
- qa_flags
- manual_corrections
- exports
- reports
- report_sections
- municipal_comments
- audit_logs

**Important audit fields:**

- created_by
- reviewed_by
- approved_by
- approved_at
- source_video_id
- confidence_score
- correction_reason

## 12. User Roles

**Roles:**

- Owner
- Admin
- Engineer
- Analyst
- Reviewer
- Client viewer

**Permissions:**

| Role | Capabilities |
|------|--------------|
| Owner | Manage billing, manage organization, view all projects |
| Engineer | Approve final counts, approve report drafts, lock submission package |
| Analyst | Upload videos, review counts, correct AI errors |
| Client viewer | View final exports only |

## 13. Output Packages

**V1 output:**

- TMC Excel
- Count summary PDF
- QA report
- Movement diagram

**V2 output:**

- Traffic study draft Word file
- Appendix package
- Municipal comment response draft

**V3 output:**

- Synchro/SIDRA/HCS support
- Scenario comparison
- Full transportation study workbench

## 14. Product Roadmap

### Phase 0 — Discovery

**Goal:** Confirm workflow and data.

**Tasks:**

- Collect sample videos
- Collect approved count sheets
- Collect municipal templates
- Interview friend’s analysts
- Map current workflow
- Identify cost per count
- Identify turnaround time

**Deliverable:** Requirements freeze.

### Phase 1 — AI Traffic Count MVP

**Goal:** Video to TMC Excel.

**Build:**

- Upload
- Draw zones
- Detect vehicles
- Track vehicles
- Count movements
- Export Excel
- QA flags
- Manual correction

**Deliverable:** Pilot with friend’s company.

### Phase 2 — QA and Accuracy Platform

**Goal:** Make AI commercially trustworthy.

**Build:**

- Confidence dashboard
- Review queue
- Human correction tools
- Accuracy benchmark dashboard
- Audit trail

**Deliverable:** Engineer-approved count workflow.

### Phase 3 — Municipality Compliance Layer

**Goal:** Support Ontario municipal requirements.

**Build:**

- Municipality profile database
- Submission checklist
- Count metadata requirement
- Report structure templates

**Deliverable:** Municipality-ready output package.

### Phase 4 — Report Generator

**Goal:** Counts to draft traffic study.

**Build:**

- Word report generation
- Executive summary
- Existing conditions
- Count methodology
- Charts and figures
- Appendix generation

**Deliverable:** Engineer-editable draft report.

### Phase 5 — Advanced Traffic Engineering

**Goal:** Move beyond counting.

**Build:**

- Queue length detection
- Gap analysis support
- Parking count support
- Pedestrian/cyclist safety metrics
- Near-miss detection
- Synchro/SIDRA/HCS import/export support

**Deliverable:** Full traffic engineering workbench.

## 15. Pricing Model

**For friend’s internal use:** Free/internal pilot

**For external firms later:**

| Option | Pricing |
|--------|---------|
| A | $499/month per firm + $99 per processed intersection video |
| B | $999/month, includes fixed number of video hours, overage per hour |
| C | Enterprise plan — custom pricing, private deployment, custom municipal templates |

**Best recommendation:** Hybrid pricing — monthly platform fee + per processed video hour.

## 16. Risks

**Main risks:**

1. AI count accuracy not high enough
2. Poor camera angles
3. Night/rain/snow performance
4. Municipality rejection
5. Engineer liability
6. Data privacy
7. Large video processing cost
8. Difficult roundabout tracking
9. Human correction still required
10. Competitors with existing datasets

**Mitigation:**

- Engineer review mandatory
- QA flags
- Confidence scoring
- Audit trail
- Start with controlled intersection types
- Use real approved count sheets for training
- Do not overpromise full automation

## 17. Legal and Professional Boundary

The platform must include this principle:

> TrafficFlow AI does not provide professional engineering judgment. Outputs are draft technical materials requiring review and approval by qualified professionals before submission to municipalities, regions, or government agencies.

## 18. Best First Build

The first commercial feature should be:

Upload 2-hour intersection video → AI creates 15-minute TMC Excel → analyst reviews flagged clips → engineer approves final count.

Do this very well before adding full reports.

## 19. Immediate Next Steps

Ask your friend for:

1. 20 sample traffic videos
2. Matching final count spreadsheets
3. 3 approved traffic reports
4. 3 municipal comment letters
5. Current Excel templates
6. Current report templates
7. Current cost per count
8. Current turnaround time
9. Current number of counts per month
10. Most common municipalities served

Then build a prototype accuracy benchmark.

## 20. Final Product Vision

TrafficFlow AI should become the AI operating system for traffic engineering consultants. Not only traffic counting.

**Long-term platform:**

Traffic Video → AI Counts → QA Review → TMC Tables → Charts → Traffic Study Draft → Municipal Comment Response → Final Engineer Submission Package

**The winning strategy is not just computer vision. The real moat is:**

- Municipality-specific compliance
- Approved report templates
- Real traffic video datasets
- QA workflow
- Engineer trust
- Audit trail
- Integration with traffic engineering software
