import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(date: Date | string) {
  return new Date(date).toLocaleDateString('en-CA', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateTime(date: Date | string) {
  return new Date(date).toLocaleString('en-CA', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const TMC_VEHICLE_MOVEMENTS = [
  'NB_LEFT', 'NB_THROUGH', 'NB_RIGHT',
  'SB_LEFT', 'SB_THROUGH', 'SB_RIGHT',
  'EB_LEFT', 'EB_THROUGH', 'EB_RIGHT',
  'WB_LEFT', 'WB_THROUGH', 'WB_RIGHT',
] as const;

export const TMC_ACTIVE_MOVEMENTS = ['PED_CROSSING', 'BIKE_CROSSING', 'U_TURN'] as const;

export const TMC_ALL_MOVEMENTS = [...TMC_VEHICLE_MOVEMENTS, ...TMC_ACTIVE_MOVEMENTS];

/** Ontario / UTDF standard column headers for TMC tables */
export const TMC_TABLE_HEADERS: Record<string, string> = {
  NB_LEFT: 'NBL',
  NB_THROUGH: 'NBT',
  NB_RIGHT: 'NBR',
  SB_LEFT: 'SBL',
  SB_THROUGH: 'SBT',
  SB_RIGHT: 'SBR',
  EB_LEFT: 'EBL',
  EB_THROUGH: 'EBT',
  EB_RIGHT: 'EBR',
  WB_LEFT: 'WBL',
  WB_THROUGH: 'WBT',
  WB_RIGHT: 'WBR',
  PED_CROSSING: 'PED',
  BIKE_CROSSING: 'BIKE',
  U_TURN: 'UT',
};

export const MOVEMENT_LABELS: Record<string, string> = {
  NB_LEFT: 'NB Left',
  NB_THROUGH: 'NB Through',
  NB_RIGHT: 'NB Right',
  SB_LEFT: 'SB Left',
  SB_THROUGH: 'SB Through',
  SB_RIGHT: 'SB Right',
  EB_LEFT: 'EB Left',
  EB_THROUGH: 'EB Through',
  EB_RIGHT: 'EB Right',
  WB_LEFT: 'WB Left',
  WB_THROUGH: 'WB Through',
  WB_RIGHT: 'WB Right',
  U_TURN: 'U-Turn',
  PED_CROSSING: 'Pedestrian',
  BIKE_CROSSING: 'Bicycle',
};

export const VEHICLE_CLASS_LABELS: Record<string, string> = {
  PASSENGER_CAR: 'Passenger Car',
  SUV_PICKUP: 'SUV/Pickup',
  VAN: 'Van',
  SINGLE_UNIT_TRUCK: 'Single-Unit Truck',
  TRACTOR_TRAILER: 'Tractor Trailer',
  BUS: 'Bus',
  MOTORCYCLE: 'Motorcycle',
  BICYCLE: 'Bicycle',
  PEDESTRIAN: 'Pedestrian',
  EMERGENCY: 'Emergency',
  UNKNOWN: 'Unknown',
};

export const REPORT_TYPE_LABELS: Record<string, string> = {
  TRAFFIC_IMPACT_STUDY: 'Traffic Impact Study',
  TRANSPORTATION_IMPACT_ASSESSMENT: 'Transportation Impact Assessment',
  TRANSPORTATION_MOBILITY_PLAN: 'Transportation Mobility Plan',
  PARKING_STUDY: 'Parking Study',
  TRAFFIC_AND_PARKING_STUDY: 'Traffic and Parking Study',
  TRANSPORTATION_ADDENDUM: 'Transportation Addendum',
  MUNICIPAL_COMMENT_RESPONSE: 'Municipal Comment Response',
};

export const ROLE_LABELS: Record<string, string> = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  ENGINEER: 'Engineer',
  ANALYST: 'Analyst',
  REVIEWER: 'Reviewer',
  CLIENT_VIEWER: 'Client Viewer',
};

export const LEGAL_DISCLAIMER =
  'TrafficFlow AI does not provide professional engineering judgment. Outputs are draft technical materials requiring review and approval by qualified professionals before submission to municipalities, regions, or government agencies.';

export const MUNICIPALITY_DISCLAIMER =
  'Configured per municipal Terms of Reference (ToR). OTM Book 12 and local count standards apply. P.Eng. verification required before submission to Ontario municipalities, regions, or agencies.';

/** Converts BigInt (and nested BigInt) for JSON responses — Prisma returns fileSize as bigint. */
export function serializeForJson<T>(data: T): T {
  return JSON.parse(JSON.stringify(data, (_, value) => (typeof value === 'bigint' ? value.toString() : value)));
}
