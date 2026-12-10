import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_ADDRESSES,
  DEFAULT_CARDS,
  accountStorageKey,
  getActiveAddressId,
  getRecentContactIds,
  getSavedAddresses,
  getSavedCards,
  saveActiveAddressId,
  saveRecentContactIds,
  saveSavedAddresses,
  saveSavedCards,
  type SavedAddress,
  type SavedCard,
} from '@/lib/customerPrefs';
import { supabase } from '@/lib/supabase';
import { calculateDistanceKm, tryResolveAreaCoordinates } from '@/utils/locationCoords';
import { useAuth } from '@/context/AuthContext';
import type {
  ApprovalStatus,
  BookingType,
  JobStatus,
  PaymentMethod,
  PaymentStatus,
  ServiceCategory,
  DirectoryWorker as Worker,
} from '@/types/database';

export interface CustomerJobItem {
  id: string;
  workerId: string | null;
  workerName: string;
  workerRole: string;
  workerAvatar: string | null;
  categoryId: string;
  categoryName: string;
  bookingType: BookingType;
  title: string;
  description: string;
  address: string;
  scheduledDateLabel: string;
  scheduledTimeLabel: string;
  hourlyRateLkr: number;
  budgetLkr?: number;
  priorityBoostLkr: number;
  upfrontMaterialLkr: number;
  estimatedHours: number;
  status: JobStatus;
  paymentStatus: PaymentStatus;
  paymentMethod?: PaymentMethod;
  photoUrls: string[];
  reviewSubmitted?: boolean;
  reviewRating?: number;
  reviewComment?: string;
  tipLkr?: number;
  isGigPaused?: boolean;
  cancelledBy?: 'worker' | 'customer';
  cancellationReason?: string;
  createdAt: string;
}

export interface ApprovalItemLine {
  name: string;
  priceLkr: number;
}

export interface ChatApprovalData {
  id: string;
  dateTimeLabel: string;
  baseRateLkr: number;
  estimatedHours: number;
  items: ApprovalItemLine[];
  totalEstimateLkr: number;
  status: ApprovalStatus;
}

export interface ChatMessageItem {
  id: string;
  senderRole: 'customer' | 'worker' | 'system';
  type: 'text' | 'image' | 'approval_card';
  text?: string;
  imageUri?: string;
  approval?: ChatApprovalData;
  timeLabel: string;
}

export interface ChatThreadItem {
  id: string;
  jobId: string;
  workerId: string;
  workerName: string;
  workerRole: string;
  workerAvatar: string;
  status: 'active' | 'completed';
  etaText?: string;
  lastMessage: string;
  lastTime: string;
  unread: number;
  messages: ChatMessageItem[];
}

export interface GigOfferItem {
  id: string;
  gigId: string;
  workerId: string;
  workerName: string;
  workerAvatar: string | null;
  workerRating: number;
  workerCategory: string;
  quotedLkr: number;
  etaLabel: string;
  note: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
}

const JOBS_STORAGE_KEY = 'baas.customerJobs.v3';
const PUBLIC_GIGS_STORAGE_KEY = 'baas.publicOpenGigs.v1';
const THREADS_STORAGE_KEY = 'baas.chatThreads.v3';
const GIG_OFFERS_STORAGE_KEY = 'baas.gigOffers.v1';

const INITIAL_JOBS: CustomerJobItem[] = [
  {
    id: 'job-demo-1',
    workerId: '3458479a-f0ca-4b0e-95c3-2462a24dce1d',
    workerName: 'Nimal Jayasinghe',
    workerRole: 'Expert Plumber',
    workerAvatar:
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/avatars/e24de9e1-6df4-4866-a336-b4add66b91d0/avatar.jpg?v=20261209',
    categoryId: '06d6acae-2087-4713-acbf-fa9ec9b04e9b',
    categoryName: 'Plumber',
    bookingType: 'direct',
    title: 'Kitchen Sink U-Bend Pipe Leak',
    description:
      'The kitchen sink drain pipe under the cabinet is leaking heavily whenever the tap runs for more than a few seconds.',
    address: '123 Sample Street, Colombo 05',
    scheduledDateLabel: 'Today',
    scheduledTimeLabel: '10:30 AM',
    hourlyRateLkr: 2100,
    priorityBoostLkr: 0,
    upfrontMaterialLkr: 1000,
    estimatedHours: 2,
    status: 'pending_approval',
    paymentStatus: 'unpaid',
    photoUrls: [],
    createdAt: new Date(Date.now() - 3600 * 1000).toISOString(),
  },
  {
    id: 'job-demo-4',
    workerId: 'ccb77fca-7ee5-41d1-a168-822050c07c44',
    workerName: 'Kasun Wickramasinghe',
    workerRole: 'Master Electrician',
    workerAvatar:
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/avatars/3134c0b4-dae0-400c-9903-0f8e6956108e/avatar.jpg?v=20261209',
    categoryId: 'acc04704-fa55-43e2-a81d-096177ef0328',
    categoryName: 'Electrician',
    bookingType: 'direct',
    title: 'Main DB Breaker & Surge Protector Install',
    description:
      'Installing a 32A RCCB earth-leakage breaker and surge protection module on the ground-floor distribution box.',
    address: '123 Sample Street, Colombo 05',
    scheduledDateLabel: 'Today',
    scheduledTimeLabel: '11:30 AM',
    hourlyRateLkr: 2400,
    priorityBoostLkr: 500,
    upfrontMaterialLkr: 1850,
    estimatedHours: 2,
    status: 'in_progress',
    paymentStatus: 'paid',
    paymentMethod: 'stripe',
    photoUrls: [],
    createdAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
  },
  {
    id: 'job-demo-2',
    workerId: 'b97b791b-f317-4f48-9462-c97a71b11c84',
    workerName: 'Dinesh Karunaratne',
    workerRole: 'AC Technician',
    workerAvatar:
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/avatars/91a72f92-10de-410c-8961-8b0a56724d77/avatar.jpg?v=20261209',
    categoryId: '35052b75-e7ec-4c89-bd8b-b7df92757d1c',
    categoryName: 'AC Technician',
    bookingType: 'direct',
    title: 'Split AC Servicing & Filter Cleaning',
    description:
      'Master bedroom inverter AC unit needs indoor coil wash, drain flush, and refrigerant pressure verification.',
    address: '123 Sample Street, Colombo 05',
    scheduledDateLabel: 'Tomorrow',
    scheduledTimeLabel: '10:00 AM',
    hourlyRateLkr: 2600,
    priorityBoostLkr: 0,
    upfrontMaterialLkr: 0,
    estimatedHours: 1.5,
    status: 'accepted',
    paymentStatus: 'unpaid',
    photoUrls: [],
    createdAt: new Date(Date.now() - 86400 * 1000).toISOString(),
  },
  {
    id: 'job-demo-5',
    workerId: '49ea4d09-58be-46b4-91a1-93cc0aa633d3',
    workerName: 'Chamara Bandara',
    workerRole: 'Senior Carpenter',
    workerAvatar:
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/avatars/511606d3-8ccf-4810-b79e-62dbda3e8e47/avatar.jpg?v=20261209',
    categoryId: 'eddbad1c-b009-4327-9d00-b3ae17bc124d',
    categoryName: 'Carpenter',
    bookingType: 'direct',
    title: 'Teak Pantry Cupboard Hinge & Drawer Repair',
    description:
      'Replace two sagging soft-close hinges on the upper pantry cabinet and align the cutlery drawer rail.',
    address: '18 Pedris Road, Colombo 03',
    scheduledDateLabel: 'Fri',
    scheduledTimeLabel: '9:30 AM',
    hourlyRateLkr: 2300,
    priorityBoostLkr: 0,
    upfrontMaterialLkr: 750,
    estimatedHours: 2,
    status: 'accepted',
    paymentStatus: 'cash_deposited',
    paymentMethod: 'cash',
    photoUrls: [],
    createdAt: new Date(Date.now() - 30 * 3600 * 1000).toISOString(),
  },
  {
    id: 'gig-demo-1',
    workerId: null,
    workerName: 'Priority Matching...',
    workerRole: 'Electrician',
    workerAvatar: null,
    categoryId: '18f40b21-7a91-4d8e-b3d1-1a92c40e9112',
    categoryName: 'Electrician',
    bookingType: 'public_post',
    title: 'Ceiling Fan & LED Track Light Installation',
    description:
      'Need to mount two KDK ceiling fans with wall regulators and wire one 4-spot LED track rail in the dining room.',
    address: '123 Sample Street, Colombo 05',
    scheduledDateLabel: 'Today',
    scheduledTimeLabel: '4:00 PM',
    hourlyRateLkr: 2200,
    budgetLkr: 4500,
    priorityBoostLkr: 500,
    upfrontMaterialLkr: 0,
    estimatedHours: 2,
    status: 'open',
    paymentStatus: 'paid',
    paymentMethod: 'stripe',
    photoUrls: [],
    createdAt: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
  },
  {
    id: 'gig-demo-2',
    workerId: null,
    workerName: 'Open to Nearby Pros',
    workerRole: 'Gardener',
    workerAvatar: null,
    categoryId: '6c42d900-4455-4e21-8a11-2b3c4d5e6f01',
    categoryName: 'Gardener',
    bookingType: 'public_post',
    title: 'Garden Hedge Trimming & Green Waste Clearance',
    description:
      'Trim boundary bougainvillea hedge, mow front lawn (~4 perches), and bag trimmings for council collection.',
    address: '18 Pedris Road, Colombo 03',
    scheduledDateLabel: 'Sat',
    scheduledTimeLabel: '8:00 AM',
    hourlyRateLkr: 1750,
    budgetLkr: 3500,
    priorityBoostLkr: 0,
    upfrontMaterialLkr: 0,
    estimatedHours: 2,
    status: 'open',
    paymentStatus: 'unpaid',
    photoUrls: [],
    createdAt: new Date(Date.now() - 18 * 3600 * 1000).toISOString(),
  },
  {
    id: 'gig-demo-3',
    workerId: null,
    workerName: 'Priority Matching...',
    workerRole: 'Painter',
    workerAvatar: null,
    categoryId: '7d55a112-8899-4a01-9f22-3c4d5e6f7a02',
    categoryName: 'Painter',
    bookingType: 'public_post',
    title: 'Living Room Accent Wall Repainting',
    description:
      'Prep hairline plaster cracks, apply primer coat, and finish two coats of Dulux matte emulsion on a 14ft x 10ft wall.',
    address: '123 Sample Street, Colombo 05',
    scheduledDateLabel: 'Tomorrow',
    scheduledTimeLabel: '9:00 AM',
    hourlyRateLkr: 2200,
    budgetLkr: 8500,
    priorityBoostLkr: 1000,
    upfrontMaterialLkr: 0,
    estimatedHours: 4,
    status: 'open',
    paymentStatus: 'paid',
    paymentMethod: 'stripe',
    photoUrls: [],
    createdAt: new Date(Date.now() - 26 * 3600 * 1000).toISOString(),
  },
  {
    id: 'gig-demo-4',
    workerId: null,
    workerName: 'Priority Matching...',
    workerRole: 'Plumber',
    workerAvatar: null,
    categoryId: '06d6acae-2087-4713-acbf-fa9ec9b04e9b',
    categoryName: 'Plumber',
    bookingType: 'public_post',
    title: 'Overhead Tank Float Valve & Pressure Booster Check',
    description:
      'Roof water tank overflows at night and pressure booster cycles every 20 seconds. Need float valve replacement and non-return valve inspection.',
    address: '42 Park Street, Colombo 02',
    scheduledDateLabel: 'Today',
    scheduledTimeLabel: '5:30 PM',
    hourlyRateLkr: 2000,
    budgetLkr: 5000,
    priorityBoostLkr: 500,
    upfrontMaterialLkr: 0,
    estimatedHours: 2,
    status: 'open',
    paymentStatus: 'paid',
    paymentMethod: 'stripe',
    photoUrls: [],
    createdAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
  },
  {
    id: 'gig-demo-5',
    workerId: null,
    workerName: 'Priority Matching...',
    workerRole: 'AC Technician',
    workerAvatar: null,
    categoryId: '35052b75-e7ec-4c89-bd8b-b7df92757d1c',
    categoryName: 'AC Technician',
    bookingType: 'public_post',
    title: '2x Split AC Chemical Coil Wash & Drain Flush',
    description:
      'Service two 18,000 BTU inverter AC units (living room and master bedroom) with indoor coil wash bag and outdoor condenser rinse.',
    address: '42 Park Street, Colombo 02',
    scheduledDateLabel: 'Tomorrow',
    scheduledTimeLabel: '11:00 AM',
    hourlyRateLkr: 2500,
    budgetLkr: 7500,
    priorityBoostLkr: 500,
    upfrontMaterialLkr: 0,
    estimatedHours: 3,
    status: 'open',
    paymentStatus: 'paid',
    paymentMethod: 'stripe',
    photoUrls: [],
    createdAt: new Date(Date.now() - 6 * 3600 * 1000).toISOString(),
  },
  {
    id: 'gig-demo-6',
    workerId: null,
    workerName: 'Open to Nearby Pros',
    workerRole: 'Carpenter',
    workerAvatar: null,
    categoryId: 'eddbad1c-b009-4327-9d00-b3ae17bc124d',
    categoryName: 'Carpenter',
    bookingType: 'public_post',
    title: 'Wardrobe Sliding Track & Bedroom Door Lock Fix',
    description:
      'Replace jammed bottom rollers on 2-door teak sliding wardrobe and align bedroom mortise latch.',
    address: '18 Pedris Road, Colombo 03',
    scheduledDateLabel: 'Sun',
    scheduledTimeLabel: '10:00 AM',
    hourlyRateLkr: 2300,
    budgetLkr: 4600,
    priorityBoostLkr: 0,
    upfrontMaterialLkr: 0,
    estimatedHours: 2,
    status: 'open',
    paymentStatus: 'unpaid',
    photoUrls: [],
    createdAt: new Date(Date.now() - 12 * 3600 * 1000).toISOString(),
  },
  {
    id: 'gig-demo-7',
    workerId: null,
    workerName: 'Open to Nearby Pros',
    workerRole: 'Contractor',
    workerAvatar: null,
    categoryId: '0de7b5b2-18bb-477e-b8cb-d308707f6a44',
    categoryName: 'Contractor',
    bookingType: 'public_post',
    title: 'Balcony Waterproofing & Tile Grout Sealing',
    description:
      'Rake out cracked grout between 14 outdoor porcelain tiles and apply epoxy waterproof grout + perimeter silicone.',
    address: '42 Park Street, Colombo 02',
    scheduledDateLabel: 'Mon',
    scheduledTimeLabel: '9:00 AM',
    hourlyRateLkr: 2500,
    budgetLkr: 11000,
    priorityBoostLkr: 0,
    upfrontMaterialLkr: 0,
    estimatedHours: 4,
    status: 'open',
    paymentStatus: 'unpaid',
    isGigPaused: true,
    photoUrls: [],
    createdAt: new Date(Date.now() - 36 * 3600 * 1000).toISOString(),
  },
  {
    id: 'job-demo-3',
    workerId: '3458479a-f0ca-4b0e-95c3-2462a24dce1d',
    workerName: 'Nimal Jayasinghe',
    workerRole: 'Master Plumber',
    workerAvatar:
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/avatars/e24de9e1-6df4-4866-a336-b4add66b91d0/avatar.jpg?v=20261209',
    categoryId: '06d6acae-2087-4713-acbf-fa9ec9b04e9b',
    categoryName: 'Plumber',
    bookingType: 'direct',
    title: 'Bathroom Concealed Valve Replacement',
    description: 'Replaced leaking brass angle valve and tested line pressure across all taps.',
    address: '18 Pedris Road, Colombo 03',
    scheduledDateLabel: 'Mon',
    scheduledTimeLabel: '2:00 PM',
    hourlyRateLkr: 2100,
    priorityBoostLkr: 0,
    upfrontMaterialLkr: 650,
    estimatedHours: 1,
    status: 'completed',
    paymentStatus: 'paid',
    paymentMethod: 'stripe',
    photoUrls: [],
    createdAt: new Date(Date.now() - 3 * 86400 * 1000).toISOString(),
  },
  {
    id: 'job-demo-6',
    workerId: '25ca0627-a7b0-4bd6-8ab9-f9fb491b7e6d',
    workerName: 'Ruwan Perera',
    workerRole: 'Exterior Painter',
    workerAvatar:
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/avatars/6a6cdeff-f408-4828-8764-e5220107705a/avatar.jpg?v=20261209',
    categoryId: '9714a3b7-162d-4595-9687-67119a3c84b4',
    categoryName: 'Painter',
    bookingType: 'direct',
    title: 'Balcony Waterproofing & Weathercoat',
    description:
      'Scraped flaking monsoon damp patches, applied two coats of elastomeric waterproofing and exterior weathercoat.',
    address: '123 Sample Street, Colombo 05',
    scheduledDateLabel: 'Last Fri',
    scheduledTimeLabel: '9:00 AM',
    hourlyRateLkr: 1950,
    priorityBoostLkr: 0,
    upfrontMaterialLkr: 2400,
    estimatedHours: 3,
    status: 'completed',
    paymentStatus: 'paid',
    paymentMethod: 'stripe',
    photoUrls: [],
    createdAt: new Date(Date.now() - 5 * 86400 * 1000).toISOString(),
  },
  {
    id: 'job-demo-7',
    workerId: 'b97b791b-f317-4f48-9462-c97a71b11c84',
    workerName: 'Dinesh Karunaratne',
    workerRole: 'AC Technician',
    workerAvatar:
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/avatars/91a72f92-10de-410c-8961-8b0a56724d77/avatar.jpg?v=20261209',
    categoryId: '35052b75-e7ec-4c89-bd8b-b7df92757d1c',
    categoryName: 'AC Technician',
    bookingType: 'direct',
    title: 'Inverter AC Gas Top-Up & Outdoor Wash',
    description:
      'Pressure-washed outdoor condenser fins, topped up R32 refrigerant, and calibrated thermostat sensor.',
    address: 'Level 12, World Trade Center, Colombo 01',
    scheduledDateLabel: 'Nov 24',
    scheduledTimeLabel: '11:00 AM',
    hourlyRateLkr: 2600,
    priorityBoostLkr: 0,
    upfrontMaterialLkr: 1200,
    estimatedHours: 1.5,
    status: 'completed',
    paymentStatus: 'cash_deposited',
    paymentMethod: 'cash',
    reviewSubmitted: true,
    reviewRating: 5,
    reviewComment: 'Super fast and cooling is back to 100%.',
    tipLkr: 500,
    photoUrls: [],
    createdAt: new Date(Date.now() - 9 * 86400 * 1000).toISOString(),
  },
  {
    id: 'job-demo-8',
    workerId: 'ccb77fca-7ee5-41d1-a168-822050c07c44',
    workerName: 'Kasun Wickramasinghe',
    workerRole: 'Master Electrician',
    workerAvatar:
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/avatars/3134c0b4-dae0-400c-9903-0f8e6956108e/avatar.jpg?v=20261209',
    categoryId: 'acc04704-fa55-43e2-a81d-096177ef0328',
    categoryName: 'Electrician',
    bookingType: 'direct',
    title: 'Smart Doorbell & Porch Sensor Setup',
    description:
      'Installed 24V transformer, concealed cabling to gate pillar, and calibrated motion porch floodlight.',
    address: '123 Sample Street, Colombo 05',
    scheduledDateLabel: 'Nov 18',
    scheduledTimeLabel: '4:30 PM',
    hourlyRateLkr: 2400,
    priorityBoostLkr: 0,
    upfrontMaterialLkr: 900,
    estimatedHours: 1.5,
    status: 'completed',
    paymentStatus: 'paid',
    paymentMethod: 'stripe',
    reviewSubmitted: true,
    reviewRating: 5,
    reviewComment: 'Clean wiring and very neat finish around the pillar.',
    tipLkr: 200,
    photoUrls: [],
    createdAt: new Date(Date.now() - 15 * 86400 * 1000).toISOString(),
  },
  {
    id: 'job-demo-9',
    workerId: '49ea4d09-58be-46b4-91a1-93cc0aa633d3',
    workerName: 'Chamara Bandara',
    workerRole: 'Senior Carpenter',
    workerAvatar:
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/avatars/511606d3-8ccf-4810-b79e-62dbda3e8e47/avatar.jpg?v=20261209',
    categoryId: 'eddbad1c-b009-4327-9d00-b3ae17bc124d',
    categoryName: 'Carpenter',
    bookingType: 'direct',
    title: 'Main Teak Door Planing & Lock Alignment',
    description:
      'Planed swollen lower edge of the front teak door and realigned the mortise strike plate for smooth locking.',
    address: '18 Pedris Road, Colombo 03',
    scheduledDateLabel: 'Nov 10',
    scheduledTimeLabel: '10:00 AM',
    hourlyRateLkr: 2300,
    priorityBoostLkr: 0,
    upfrontMaterialLkr: 450,
    estimatedHours: 2,
    status: 'completed',
    paymentStatus: 'paid',
    paymentMethod: 'stripe',
    photoUrls: [],
    createdAt: new Date(Date.now() - 22 * 86400 * 1000).toISOString(),
  },
  {
    id: 'job-demo-cancelled-1',
    workerId: '7455dfa7-ba15-43b4-9d88-5eb2ae7486f3',
    workerName: 'Saman Kumara',
    workerRole: 'Gardener',
    workerAvatar:
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/avatars/7df82450-5291-42cd-83e0-9c4bfffd1203/avatar.jpg?v=20261209',
    categoryId: '9d2fac15-278f-4f94-9622-df5e08229bb1',
    categoryName: 'Gardener',
    bookingType: 'direct',
    title: 'Garden Hedge & Lawn Cleanup',
    description:
      'Trim boundary bougainvillea hedge and clear front lawn trimmings.',
    address: '123 Sample Street, Colombo 05',
    scheduledDateLabel: 'Yesterday',
    scheduledTimeLabel: '3:00 PM',
    hourlyRateLkr: 1700,
    priorityBoostLkr: 0,
    upfrontMaterialLkr: 0,
    estimatedHours: 1,
    status: 'cancelled',
    paymentStatus: 'unpaid',
    photoUrls: [],
    cancelledBy: 'worker',
    cancellationReason: 'Pro had an urgent family emergency and cancelled before arrival. No fee was charged.',
    createdAt: new Date(Date.now() - 2 * 86400 * 1000).toISOString(),
  },
];

const DEMO_THREAD_IDS = new Set([
  'thread-1', 'thread-2', 'thread-3', 'thread-4',
  'thread-5', 'thread-6', 'thread-7', 'thread-8',
]);

const INITIAL_GIG_OFFERS: GigOfferItem[] = [
  {
    id: 'offer-demo-1',
    gigId: 'gig-demo-1',
    workerId: 'ccb77fca-7ee5-41d1-a168-822050c07c44',
    workerName: 'Kasun Wickramasinghe',
    workerAvatar:
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/avatars/3134c0b4-dae0-400c-9903-0f8e6956108e/avatar.jpg?v=20261209',
    workerRating: 4.9,
    workerCategory: 'Electrician',
    quotedLkr: 4500,
    etaLabel: 'Can arrive today 3:45 PM',
    note: 'I have KDK regulator wiring clips and concrete anchor bolts in my van.',
    status: 'pending',
    createdAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
  },
  {
    id: 'offer-demo-2',
    gigId: 'gig-demo-1',
    workerId: 'c8b19a94-57dc-423c-b197-66541c90fa37',
    workerName: 'Tharindu Silva',
    workerAvatar:
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/avatars/0316918e-cfa4-42a6-9038-296fd04cf36f/avatar.jpg?v=20261209',
    workerRating: 4.7,
    workerCategory: 'Electrician',
    quotedLkr: 4800,
    etaLabel: 'Available today 4:30 PM',
    note: 'Includes laser alignment for the LED track rail.',
    status: 'declined',
    createdAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
  },
  {
    id: 'offer-demo-3',
    gigId: 'gig-demo-4',
    workerId: '3458479a-f0ca-4b0e-95c3-2462a24dce1d',
    workerName: 'Nimal Jayasinghe',
    workerAvatar:
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/avatars/e24de9e1-6df4-4866-a336-b4add66b91d0/avatar.jpg?v=20261209',
    workerRating: 4.8,
    workerCategory: 'Plumber',
    quotedLkr: 4800,
    etaLabel: 'Can arrive in 40 mins',
    note: 'Carrying spare 1-inch brass float valves and PTFE tape.',
    status: 'pending',
    createdAt: new Date(Date.now() - 90 * 60 * 1000).toISOString(),
  },
  {
    id: 'offer-demo-4',
    gigId: 'gig-demo-5',
    workerId: '8653e6ba-841f-4e79-aeaf-b4bfa1d8ebc3',
    workerName: 'Asela Gunasekara',
    workerAvatar:
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/avatars/720ce502-e3ee-4e56-86e6-6b362860d853/avatar.jpg?v=20261209',
    workerRating: 4.9,
    workerCategory: 'AC Technician',
    quotedLkr: 7200,
    etaLabel: 'Tomorrow 11:00 AM sharp',
    note: 'Full chemical coil wash + drain line pressure flush for both units.',
    status: 'accepted',
    createdAt: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
  },
  {
    id: 'offer-demo-5',
    gigId: 'gig-demo-5',
    workerId: 'b97b791b-f317-4f48-9462-c97a71b11c84',
    workerName: 'Dinesh Karunaratne',
    workerAvatar:
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/avatars/91a72f92-10de-410c-8961-8b0a56724d77/avatar.jpg?v=20261209',
    workerRating: 4.8,
    workerCategory: 'AC Technician',
    quotedLkr: 7800,
    etaLabel: 'Tomorrow 1:00 PM',
    note: 'Includes R32 pressure check on both outdoor units.',
    status: 'pending',
    createdAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
  },
  {
    id: 'offer-demo-6',
    gigId: 'gig-demo-3',
    workerId: '25ca0627-a7b0-4bd6-8ab9-f9fb491b7e6d',
    workerName: 'Ruwan Perera',
    workerAvatar:
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/avatars/6a6cdeff-f408-4828-8764-e5220107705a/avatar.jpg?v=20261209',
    workerRating: 4.8,
    workerCategory: 'Painter',
    quotedLkr: 8200,
    etaLabel: 'Tomorrow 9:00 AM',
    note: 'Can finish crack putty, primer, and two Dulux coats in one day.',
    status: 'pending',
    createdAt: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
  },
];

interface CreateBookingInput {
  worker: Worker;
  dateLabel: string;
  timeLabel: string;
  address: string;
  description: string;
  photoUrls: string[];
}

interface CreateGigInput {
  category: ServiceCategory;
  title: string;
  description: string;
  address: string;
  budgetLkr: number;
  priorityBoost?: boolean;
  priorityBoostLkr?: number;
  photoUrls?: string[];
  paymentStatus?: PaymentStatus;
  paymentMethod?: PaymentMethod;
  scheduledDateLabel: string;
  scheduledTimeLabel: string;
}

interface AppStateContextValue {
  categories: ServiceCategory[];
  workers: Worker[];
  marketplaceLoading: boolean;
  marketplaceError: string | null;
  refreshMarketplace: () => Promise<void>;

  savedAddresses: SavedAddress[];
  activeAddress: SavedAddress;
  selectAddress: (id: string) => Promise<void>;
  addAddress: (addr: Omit<SavedAddress, 'id'>) => Promise<SavedAddress>;
  saveHomeAddress: (addr: { line: string; latitude?: number; longitude?: number }) => Promise<void>;
  removeAddress: (id: string) => Promise<void>;

  savedCards: SavedCard[];
  addCard: (card: Omit<SavedCard, 'id'>) => Promise<void>;
  updateCard: (id: string, patch: Partial<Omit<SavedCard, 'id'>>) => Promise<void>;
  removeCard: (id: string) => Promise<void>;


  recentWorkers: Worker[];
  addRecentContact: (workerId: string) => Promise<void>;

  jobs: CustomerJobItem[];
  publicGigs: CustomerJobItem[];
  createBooking: (input: CreateBookingInput) => Promise<{ job: CustomerJobItem; thread: ChatThreadItem }>;
  createGig: (input: CreateGigInput) => Promise<CustomerJobItem>;
  updateGig: (
    gigId: string,
    patch: {
      category: ServiceCategory;
      title: string;
      description: string;
      address: string;
      budgetLkr: number;
      scheduledDateLabel: string;
      scheduledTimeLabel: string;
      photoUrls?: string[];
    }
  ) => void;
  toggleGigActive: (gigId: string) => void;
  deleteGig: (gigId: string) => void;
  cancelBooking: (jobId: string, reason?: string) => void;
  acceptGigOffer: (gigId: string, worker: Worker, quotedLkr: number) => Promise<ChatThreadItem>;

  threads: ChatThreadItem[];
  unreadChatCount: number;
  openOrCreateThreadForWorker: (worker: Worker) => Promise<ChatThreadItem>;
  markThreadRead: (threadId: string) => void;
  sendTextMessage: (threadId: string, text: string) => void;
  sendImageMessage: (threadId: string, imageUri: string) => void;
  respondToApproval: (threadId: string, approvalId: string, decision: 'approved' | 'declined') => CustomerJobItem | null;
  sendNegotiation: (threadId: string, approvalId: string, proposedTotalLkr: number, note: string) => void;

  completeCheckout: (jobId: string, method: PaymentMethod) => void;
  submitReview: (jobId: string, rating: number, comment: string, tipLkr: number) => void;

  gigOffers: GigOfferItem[];
  submitGigOffer: (input: Omit<GigOfferItem, 'id' | 'status' | 'createdAt'>) => GigOfferItem;
  withdrawGigOffer: (gigId: string, workerId: string) => void;
}

const AppStateContext = createContext<AppStateContextValue | undefined>(undefined);

function formatLkrLocal(amount: number): string {
  return `LKR ${Math.round(amount).toLocaleString('en-LK')}`;
}

function nowTimeLabel(): string {
  const now = new Date();
  let hours = now.getHours();
  const mins = String(now.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${hours}:${mins} ${ampm}`;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (value: string) => UUID_PATTERN.test(value);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const { client, profile, sessionId } = useAuth();
  const profileId = profile?.id ?? 'guest';
  return (
    <ScopedAppStateProvider
      key={`${sessionId ?? 'guest'}:${profileId}`}
      client={client}
      profileId={profileId}
      homeAddress={profile?.homeAddress ?? null}>
      {children}
    </ScopedAppStateProvider>
  );
}

function ScopedAppStateProvider({
  children,
  client,
  profileId,
  homeAddress,
}: {
  children: React.ReactNode;
  client: ReturnType<typeof useAuth>['client'];
  profileId: string;
  homeAddress: string | null;
}) {
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [marketplaceLoading, setMarketplaceLoading] = useState(true);
  const [marketplaceError, setMarketplaceError] = useState<string | null>(null);

  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>(DEFAULT_ADDRESSES);
  const [activeAddressId, setActiveAddressId] = useState<string>(DEFAULT_ADDRESSES[0].id);
  const [savedCards, setSavedCards] = useState<SavedCard[]>(DEFAULT_CARDS);
  const [recentContactIds, setRecentContactIds] = useState<string[]>([]);
  const [jobs, setJobs] = useState<CustomerJobItem[]>([]);
  const [publicGigs, setPublicGigs] = useState<CustomerJobItem[]>([]);
  const [threads, setThreads] = useState<ChatThreadItem[]>([]);
  const [gigOffers, setGigOffers] = useState<GigOfferItem[]>([]);

  const refreshMarketplace = useCallback(async () => {
    setMarketplaceError(null);
    try {
      const [catRes, workerRes] = await Promise.all([
        supabase
          .from('service_categories')
          .select('*')
          .eq('is_active', true)
          .order('sort_order', { ascending: true }),
        supabase
          .from('worker_directory')
          .select('*')
          .eq('is_available', true)
          .order('rating', { ascending: false }),
      ]);

      if (catRes.error) throw catRes.error;
      if (workerRes.error) throw workerRes.error;

      const nextCats = (catRes.data as ServiceCategory[]) ?? [];
      setCategories(nextCats);
      setWorkers((workerRes.data as Worker[]) ?? []);

      if (profileId !== 'guest') {
        const [gigsRes, offersRes] = await Promise.all([
          client.rpc('list_public_gigs').retry(false),
          client.from('gig_offers').select('*').order('created_at', { ascending: false }),
        ]);

        if (!gigsRes.error && Array.isArray(gigsRes.data)) {
          const catMap = new Map(nextCats.map((c) => [c.id, c]));
          const mappedRemote = gigsRes.data.map((row) => {
            const r = row as {
              id: string;
              customer_id: string;
              worker_id: string | null;
              category_id: string;
              title: string;
              description: string;
              issue_description: string | null;
              address: string;
              hourly_rate_lkr: number;
              total_amount_lkr: number | null;
              upfront_requested_lkr: number;
              status: string;
              payment_status: string;
              payment_method: string | null;
              photo_urls: string[] | null;
              created_at: string;
            };
            const cat = catMap.get(r.category_id);
            const parts = (r.issue_description ?? '').split(' · ');
            const boost = Number(r.upfront_requested_lkr ?? 0);
            const item: CustomerJobItem = {
              id: r.id,
              workerId: r.worker_id,
              workerName: boost > 0 ? 'Priority Matching...' : 'Open to Nearby Pros',
              workerRole: cat?.name ?? 'Specialist',
              workerAvatar: null,
              categoryId: r.category_id,
              categoryName: cat?.name ?? 'Specialist',
              bookingType: 'public_post',
              title: r.title,
              description: r.description,
              address: r.address,
              scheduledDateLabel: parts[0] || 'Flexible',
              scheduledTimeLabel: parts[1] || 'In-App Chat',
              hourlyRateLkr: Number(r.hourly_rate_lkr ?? cat?.base_hourly_rate_lkr ?? 2000),
              budgetLkr: Number(r.total_amount_lkr ?? r.hourly_rate_lkr ?? 2000),
              priorityBoostLkr: boost,
              upfrontMaterialLkr: 0,
              estimatedHours: 1,
              status: 'open',
              isGigPaused: r.status === 'pending_approval',
              paymentStatus: (r.payment_status as CustomerJobItem['paymentStatus']) ?? 'unpaid',
              paymentMethod: (r.payment_method as PaymentMethod | undefined) ?? undefined,
              photoUrls: Array.isArray(r.photo_urls) ? r.photo_urls : [],
              createdAt: r.created_at,
            };
            return { item, customerId: r.customer_id };
          });

          const openRemote = mappedRemote
            .filter((x) => !x.item.isGigPaused)
            .map((x) => x.item);
          const remoteTitleSet = new Set(
            mappedRemote.map((x) => x.item.title.trim().toLowerCase())
          );
          setPublicGigs((prev) => {
            const localOnly = prev.filter(
              (g) =>
                !isUuid(g.id) &&
                g.status === 'open' &&
                !remoteTitleSet.has(g.title.trim().toLowerCase())
            );
            return [...openRemote, ...localOnly];
          });

          const ownRemote = mappedRemote
            .filter((x) => x.customerId === profileId)
            .map((x) => x.item);
          const ownRemoteTitleSet = new Set(
            ownRemote.map((x) => x.title.trim().toLowerCase())
          );
          setJobs((prev) => {
            const nonRemote = prev.filter(
              (j) =>
                !(j.bookingType === 'public_post' && isUuid(j.id)) &&
                !(
                  j.bookingType === 'public_post' &&
                  !isUuid(j.id) &&
                  ownRemoteTitleSet.has(j.title.trim().toLowerCase())
                )
            );
            return [...ownRemote, ...nonRemote];
          });
        }

        if (!offersRes.error && Array.isArray(offersRes.data)) {
          const mappedOffers: GigOfferItem[] = offersRes.data.map((row) => {
            const o = row as {
              id: string;
              job_id: string;
              worker_id: string;
              worker_name: string;
              worker_avatar: string | null;
              worker_rating: number;
              worker_category: string;
              quoted_lkr: number;
              eta_label: string;
              note: string;
              status: GigOfferItem['status'];
              created_at: string;
            };
            return {
              id: o.id,
              gigId: o.job_id,
              workerId: o.worker_id,
              workerName: o.worker_name,
              workerAvatar: o.worker_avatar,
              workerRating: Number(o.worker_rating ?? 0),
              workerCategory: o.worker_category,
              quotedLkr: Number(o.quoted_lkr),
              etaLabel: o.eta_label,
              note: o.note ?? '',
              status: o.status,
              createdAt: o.created_at,
            };
          });
          setGigOffers((prev) => {
            const localOnly = prev.filter((o) => !isUuid(o.gigId));
            return [...mappedOffers, ...localOnly];
          });
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load professionals.';
      const isNetworkErr =
        msg.toLowerCase().includes('network') ||
        msg.toLowerCase().includes('fetch') ||
        msg.toLowerCase().includes('timeout');
      setMarketplaceError(
        isNetworkErr
          ? 'No internet connection. Please check your data or Wi-Fi and try again.'
          : msg
      );
    } finally {
      setMarketplaceLoading(false);
    }
  }, [client, profileId]);

  useEffect(() => {
    void refreshMarketplace();

    void Promise.all([
      getSavedAddresses(profileId),
      getActiveAddressId(profileId),
      getSavedCards(profileId),
      getRecentContactIds(profileId),
      AsyncStorage.getItem(accountStorageKey(profileId, JOBS_STORAGE_KEY)),
      AsyncStorage.getItem(PUBLIC_GIGS_STORAGE_KEY),
      AsyncStorage.getItem(accountStorageKey(profileId, THREADS_STORAGE_KEY)),
      AsyncStorage.getItem(GIG_OFFERS_STORAGE_KEY),
    ])
      .then(([addrs, activeId, cards, recentIds, rawJobs, rawPublicGigs, rawThreads, rawOffers]) => {
        if (addrs.length > 0) {
          setSavedAddresses(addrs);
          setActiveAddressId(activeId || addrs[0].id);
        } else if (homeAddress?.trim()) {
          const seeded: SavedAddress[] = [
            {
              id: 'addr-home',
              label: 'Home',
              line: homeAddress.trim(),
              latitude: DEFAULT_ADDRESSES[0].latitude,
              longitude: DEFAULT_ADDRESSES[0].longitude,
            },
          ];
          setSavedAddresses(seeded);
          setActiveAddressId('addr-home');
          void Promise.all([
            saveSavedAddresses(profileId, seeded),
            saveActiveAddressId(profileId, 'addr-home'),
          ]);
        } else {
          setSavedAddresses(DEFAULT_ADDRESSES);
          setActiveAddressId(DEFAULT_ADDRESSES[0].id);
        }
        setSavedCards(cards.length > 0 ? cards : DEFAULT_CARDS);
        setRecentContactIds(recentIds);
        if (rawJobs) {
          try {
            const parsed = JSON.parse(rawJobs) as CustomerJobItem[];
            if (Array.isArray(parsed)) {
              const cleaned = parsed.filter(
                (j) => !j.id.startsWith('job-demo-') && !j.id.startsWith('gig-demo-')
              );
              setJobs((prev) => {
                const remotePublic = prev.filter(
                  (j) => j.bookingType === 'public_post' && isUuid(j.id)
                );
                const remoteTitles = new Set(
                  remotePublic.map((j) => j.title.trim().toLowerCase())
                );
                const localRemaining = cleaned.filter(
                  (j) =>
                    !(j.bookingType === 'public_post' && isUuid(j.id)) &&
                    !(
                      j.bookingType === 'public_post' &&
                      remoteTitles.has(j.title.trim().toLowerCase())
                    )
                );
                return [...remotePublic, ...localRemaining];
              });
            }
          } catch {
            // keep default
          }
        }
        if (rawPublicGigs) {
          try {
            const parsed = JSON.parse(rawPublicGigs) as CustomerJobItem[];
            if (Array.isArray(parsed)) {
              const cleaned = parsed.filter(
                (j) => !j.id.startsWith('job-demo-') && !j.id.startsWith('gig-demo-')
              );
              setPublicGigs((prev) => {
                const remotePublic = prev.filter((g) => isUuid(g.id));
                const remoteTitles = new Set(
                  remotePublic.map((g) => g.title.trim().toLowerCase())
                );
                const localRemaining = cleaned.filter(
                  (g) => !isUuid(g.id) && !remoteTitles.has(g.title.trim().toLowerCase())
                );
                return [...remotePublic, ...localRemaining];
              });
            }
          } catch {
            // keep default
          }
        }
        if (rawThreads) {
          try {
            const parsed = JSON.parse(rawThreads) as ChatThreadItem[];
            if (Array.isArray(parsed)) setThreads(parsed.filter((thread) => !DEMO_THREAD_IDS.has(thread.id)));
          } catch {
            // keep default
          }
        }
        if (rawOffers) {
          try {
            const parsed = JSON.parse(rawOffers) as GigOfferItem[];
            if (Array.isArray(parsed)) {
              setGigOffers(parsed.filter((o) => !o.id.startsWith('offer-demo-')));
            }
          } catch {
            // keep default
          }
        }
      })
      .catch(() => {
        // Keep in-memory defaults if local storage is unavailable
      });
  }, [homeAddress, profileId, refreshMarketplace]);

  const persistJobs = useCallback((next: CustomerJobItem[]) => {
    setJobs(next);
    void AsyncStorage.setItem(accountStorageKey(profileId, JOBS_STORAGE_KEY), JSON.stringify(next)).catch(() => {
      // Non-fatal persistence error
    });
    const ownIds = new Set(jobs.map((j) => j.id));
    next.forEach((j) => ownIds.add(j.id));
    const nextOwnPublic = next.filter(
      (j) => j.bookingType === 'public_post' && j.status === 'open'
    );
    const mergedPublic = [
      ...nextOwnPublic,
      ...publicGigs.filter((g) => !ownIds.has(g.id) && g.status === 'open'),
    ];
    setPublicGigs(mergedPublic);
    void AsyncStorage.setItem(PUBLIC_GIGS_STORAGE_KEY, JSON.stringify(mergedPublic)).catch(() => {
      // Non-fatal persistence error
    });
  }, [jobs, profileId, publicGigs]);

  const persistThreads = useCallback((next: ChatThreadItem[]) => {
    setThreads(next);
    void AsyncStorage.setItem(accountStorageKey(profileId, THREADS_STORAGE_KEY), JSON.stringify(next)).catch(() => {
      // Non-fatal persistence error
    });
  }, [profileId]);

  const persistGigOffers = useCallback((next: GigOfferItem[]) => {
    setGigOffers(next);
    void AsyncStorage.setItem(GIG_OFFERS_STORAGE_KEY, JSON.stringify(next)).catch(() => {
      // Non-fatal persistence error
    });
  }, []);

  const submitGigOffer = useCallback(
    (input: Omit<GigOfferItem, 'id' | 'status' | 'createdAt'>) => {
      const existing = gigOffers.find(
        (o) => o.gigId === input.gigId && o.workerId === input.workerId
      );
      const nextOffer: GigOfferItem = {
        ...input,
        id: existing?.id ?? `offer-${Date.now()}`,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      const next = [
        nextOffer,
        ...gigOffers.filter((o) => !(o.gigId === input.gigId && o.workerId === input.workerId)),
      ];
      persistGigOffers(next);
      if (isUuid(input.gigId)) {
        void client
          .rpc('submit_gig_offer', {
            p_job_id: input.gigId,
            p_quoted_lkr: input.quotedLkr,
            p_eta_label: input.etaLabel,
            p_note: input.note,
          })
          .retry(false)
          .then(() => undefined, () => undefined);
      }
      return nextOffer;
    },
    [client, gigOffers, persistGigOffers]
  );

  const withdrawGigOffer = useCallback(
    (gigId: string, workerId: string) => {
      persistGigOffers(
        gigOffers.filter((o) => !(o.gigId === gigId && o.workerId === workerId))
      );
      if (isUuid(gigId)) {
        void client
          .rpc('withdraw_gig_offer', { p_job_id: gigId })
          .retry(false)
          .then(() => undefined, () => undefined);
      }
    },
    [client, gigOffers, persistGigOffers]
  );

  const activeAddress = useMemo(
    () => savedAddresses.find((a) => a.id === activeAddressId) ?? savedAddresses[0] ?? DEFAULT_ADDRESSES[0],
    [activeAddressId, savedAddresses]
  );

  const workersWithDistance = useMemo(() => {
    const userCoords =
      activeAddress.latitude != null && activeAddress.longitude != null
        ? { latitude: activeAddress.latitude, longitude: activeAddress.longitude }
        : tryResolveAreaCoordinates(activeAddress.line);
    if (!userCoords) return workers;
    return workers.map((worker) => {
      const workerCoords = tryResolveAreaCoordinates(worker.location_area);
      if (!workerCoords) return worker;
      return {
        ...worker,
        distance_km: calculateDistanceKm(userCoords, workerCoords),
      };
    });
  }, [activeAddress, workers]);

  const selectAddress = useCallback(async (id: string) => {
    await saveActiveAddressId(profileId, id);
    setActiveAddressId(id);
  }, [profileId]);

  const addAddress = useCallback(
    async (addr: Omit<SavedAddress, 'id'>) => {
      const created: SavedAddress = {
        ...addr,
        id: `addr-${Date.now()}`,
      };
      const next = [created, ...savedAddresses];
      await Promise.all([saveSavedAddresses(profileId, next), saveActiveAddressId(profileId, created.id)]);
      setSavedAddresses(next);
      setActiveAddressId(created.id);
      return created;
    },
    [profileId, savedAddresses]
  );

  const saveHomeAddress = useCallback(
    async (addr: { line: string; latitude?: number; longitude?: number }) => {
      const homeEntry: SavedAddress = {
        id: 'addr-home',
        label: 'Home',
        line: addr.line,
        latitude: addr.latitude,
        longitude: addr.longitude,
      };
      const hasHome = savedAddresses.some((a) => a.id === 'addr-home');
      const next = hasHome
        ? savedAddresses.map((a) => (a.id === 'addr-home' ? homeEntry : a))
        : [homeEntry, ...savedAddresses];
      await Promise.all([
        saveSavedAddresses(profileId, next),
        saveActiveAddressId(profileId, 'addr-home'),
      ]);
      setSavedAddresses(next);
      setActiveAddressId('addr-home');
    },
    [profileId, savedAddresses]
  );

  const removeAddress = useCallback(
    async (id: string) => {
      if (savedAddresses.length <= 1) {
        throw new Error('At least one saved address is required.');
      }
      const next = savedAddresses.filter((a) => a.id !== id);
      await saveSavedAddresses(profileId, next);
      setSavedAddresses(next);
      if (activeAddressId === id && next[0]) {
        await saveActiveAddressId(profileId, next[0].id);
        setActiveAddressId(next[0].id);
      }
    },
    [activeAddressId, profileId, savedAddresses]
  );

  const addCard = useCallback(
    async (card: Omit<SavedCard, 'id'>) => {
      if (savedCards.length >= 2) {
        throw new Error('Maximum of 2 saved cards allowed.');
      }
      const makeDefault = card.isDefault !== false;
      const normalizedExisting = makeDefault
        ? savedCards.map((c) => ({ ...c, isDefault: false }))
        : savedCards;
      const created: SavedCard = {
        ...card,
        isDefault: makeDefault || savedCards.length === 0,
        id: `card-${Date.now()}`,
      };
      const next =
        makeDefault || savedCards.length === 0
          ? [created, ...normalizedExisting]
          : [...normalizedExisting, created];
      await saveSavedCards(profileId, next);
      setSavedCards(next);
    },
    [profileId, savedCards]
  );

  const updateCard = useCallback(
    async (id: string, patch: Partial<Omit<SavedCard, 'id'>>) => {
      const next = savedCards.map((c) => {
        if (c.id === id) return { ...c, ...patch };
        return patch.isDefault ? { ...c, isDefault: false } : c;
      });
      await saveSavedCards(profileId, next);
      setSavedCards(next);
    },
    [profileId, savedCards]
  );

  const removeCard = useCallback(
    async (id: string) => {
      const next = savedCards.filter((c) => c.id !== id);
      await saveSavedCards(profileId, next);
      setSavedCards(next);
    },
    [profileId, savedCards]
  );

  const addRecentContact = useCallback(
    async (workerId: string) => {
      const next = [workerId, ...recentContactIds.filter((id) => id !== workerId)].slice(0, 8);
      setRecentContactIds(next);
      await saveRecentContactIds(profileId, next);
    },
    [profileId, recentContactIds]
  );

  const recentWorkers = useMemo(() => {
    if (recentContactIds.length === 0 || workers.length === 0) return [];
    const byId = new Map(workers.map((w) => [w.id, w]));
    return recentContactIds.map((id) => byId.get(id)).filter((w): w is Worker => Boolean(w));
  }, [recentContactIds, workers]);

  const createBooking = useCallback(
    async (input: CreateBookingInput) => {
      const jobId = `job-${Date.now()}`;
      const rate = Number(input.worker.hourly_rate_lkr);
      const roleTitle = input.worker.category?.name ?? 'Verified Pro';
      const newJob: CustomerJobItem = {
        id: jobId,
        workerId: input.worker.id,
        workerName: input.worker.full_name,
        workerRole: roleTitle,
        workerAvatar: input.worker.avatar_url,
        categoryId: input.worker.category_id,
        categoryName: roleTitle,
        bookingType: 'direct',
        title: `${roleTitle} Visit`,
        description: input.description,
        address: input.address,
        scheduledDateLabel: input.dateLabel,
        scheduledTimeLabel: input.timeLabel,
        hourlyRateLkr: rate,
        priorityBoostLkr: 0,
        upfrontMaterialLkr: 0,
        estimatedHours: 1,
        status: 'pending_approval',
        paymentStatus: 'unpaid',
        photoUrls: input.photoUrls,
        createdAt: new Date().toISOString(),
      };

      const threadId = `thread-${Date.now()}`;
      const timeStr = nowTimeLabel();
      const newThread: ChatThreadItem = {
        id: threadId,
        jobId,
        workerId: input.worker.id,
        workerName: input.worker.full_name,
        workerRole: roleTitle,
        workerAvatar:
          input.worker.avatar_url ??
          'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/avatars/3134c0b4-dae0-400c-9903-0f8e6956108e/avatar.jpg?v=20261209',
        status: 'active',
        etaText: `Scheduled ${input.dateLabel} • ${input.timeLabel}`,
        lastMessage: 'Booking request sent with details.',
        lastTime: timeStr,
        unread: 1,
        messages: [
          {
            id: `msg-${Date.now()}-1`,
            senderRole: 'customer',
            type: 'text',
            text: `Hi ${input.worker.full_name}, I booked you for ${input.dateLabel} at ${input.timeLabel}. Issue: ${input.description}`,
            timeLabel: timeStr,
          },
          ...(input.photoUrls.length > 0
            ? [
                {
                  id: `msg-${Date.now()}-img`,
                  senderRole: 'customer' as const,
                  type: 'image' as const,
                  imageUri: input.photoUrls[0],
                  timeLabel: timeStr,
                },
              ]
            : []),
          {
            id: `msg-${Date.now()}-2`,
            senderRole: 'worker',
            type: 'text',
            text: 'Thanks for the detailed brief! I have reviewed your photos and sent an approval summary below.',
            timeLabel: timeStr,
          },
          {
            id: `msg-${Date.now()}-3`,
            senderRole: 'worker',
            type: 'approval_card',
            timeLabel: timeStr,
            approval: {
              id: `appr-${Date.now()}`,
              dateTimeLabel: `${input.dateLabel}, ${input.timeLabel}`,
              baseRateLkr: rate,
              estimatedHours: 1,
              items: [{ name: 'Inspection & Sealant Hardware', priceLkr: 350 }],
              totalEstimateLkr: rate + 350,
              status: 'pending',
            },
          },
        ],
      };

      persistJobs([newJob, ...jobs]);
      persistThreads([newThread, ...threads.filter((t) => t.workerId !== input.worker.id)]);
      await addRecentContact(input.worker.id);

      return { job: newJob, thread: newThread };
    },
    [addRecentContact, jobs, persistJobs, persistThreads, threads]
  );

  const createGig = useCallback(
    async (input: CreateGigInput) => {
      const boost =
        typeof input.priorityBoostLkr === 'number'
          ? input.priorityBoostLkr
          : input.priorityBoost
            ? 500
            : 0;
      let gigId = `gig-${Date.now()}`;
      try {
        const { data: remoteId, error } = await client
          .rpc('create_public_gig', {
            p_category_id: input.category.id,
            p_title: input.title,
            p_description: input.description,
            p_address: input.address,
            p_budget_lkr: input.budgetLkr,
            p_priority_boost_lkr: boost,
            p_scheduled_date_label: input.scheduledDateLabel,
            p_scheduled_time_label: input.scheduledTimeLabel,
            p_payment_status: input.paymentStatus ?? 'unpaid',
            p_payment_method: input.paymentMethod ?? null,
            p_photo_urls: input.photoUrls ?? [],
          })
          .retry(false);
        if (!error && typeof remoteId === 'string' && remoteId) {
          gigId = remoteId;
        }
      } catch {
        // Fall back to local gig ID if offline
      }
      const newGig: CustomerJobItem = {
        id: gigId,
        workerId: null,
        workerName: boost > 0 ? 'Priority Matching...' : 'Open to Nearby Pros',
        workerRole: input.category.name,
        workerAvatar: null,
        categoryId: input.category.id,
        categoryName: input.category.name,
        bookingType: 'public_post',
        title: input.title,
        description: input.description,
        address: input.address,
        scheduledDateLabel: input.scheduledDateLabel,
        scheduledTimeLabel: input.scheduledTimeLabel,
        hourlyRateLkr: Number(input.category.base_hourly_rate_lkr),
        budgetLkr: input.budgetLkr,
        priorityBoostLkr: boost,
        upfrontMaterialLkr: 0,
        estimatedHours: 1,
        status: 'open',
        paymentStatus: input.paymentStatus ?? 'unpaid',
        paymentMethod: input.paymentMethod,
        photoUrls: input.photoUrls ?? [],
        createdAt: new Date().toISOString(),
      };
      persistJobs([newGig, ...jobs]);
      return newGig;
    },
    [client, jobs, persistJobs]
  );

  const toggleGigActive = useCallback(
    (gigId: string) => {
      const next = jobs.map((j) =>
        j.id === gigId ? { ...j, isGigPaused: !j.isGigPaused } : j
      );
      persistJobs(next);
      if (isUuid(gigId)) {
        void client.rpc('toggle_public_gig', { p_job_id: gigId }).retry(false).then(() => undefined, () => undefined);
      }
    },
    [client, jobs, persistJobs]
  );

  const deleteGig = useCallback(
    (gigId: string) => {
      persistJobs(jobs.filter((j) => j.id !== gigId));
      if (isUuid(gigId)) {
        void client.rpc('delete_public_gig', { p_job_id: gigId }).retry(false).then(() => undefined, () => undefined);
      }
    },
    [client, jobs, persistJobs]
  );

  const updateGig = useCallback(
    (
      gigId: string,
      patch: {
        category: ServiceCategory;
        title: string;
        description: string;
        address: string;
        budgetLkr: number;
        scheduledDateLabel: string;
        scheduledTimeLabel: string;
        photoUrls?: string[];
      }
    ) => {
      const next = jobs.map((j) =>
        j.id === gigId
          ? {
              ...j,
              categoryId: patch.category.id,
              categoryName: patch.category.name,
              workerRole: patch.category.name,
              hourlyRateLkr: Number(patch.category.base_hourly_rate_lkr),
              title: patch.title,
              description: patch.description,
              address: patch.address,
              budgetLkr: patch.budgetLkr,
              scheduledDateLabel: patch.scheduledDateLabel,
              scheduledTimeLabel: patch.scheduledTimeLabel,
              photoUrls: patch.photoUrls ?? j.photoUrls,
            }
          : j
      );
      persistJobs(next);
    },
    [jobs, persistJobs]
  );

  const cancelBooking = useCallback(
    (jobId: string, reason?: string) => {
      const next = jobs.map((j) =>
        j.id === jobId
          ? {
              ...j,
              status: 'cancelled' as JobStatus,
              cancelledBy: 'customer' as const,
              cancellationReason: reason || 'Cancelled by you from booking details.',
            }
          : j
      );
      persistJobs(next);
    },
    [jobs, persistJobs]
  );

  const openOrCreateThreadForWorker = useCallback(
    async (worker: Worker) => {
      const existing = threads.find((t) => t.workerId === worker.id);
      await addRecentContact(worker.id);
      if (existing) return existing;

      const roleTitle = worker.category?.name ?? 'Specialist';
      const timeStr = nowTimeLabel();
      const created: ChatThreadItem = {
        id: `thread-${Date.now()}`,
        jobId: `job-inq-${Date.now()}`,
        workerId: worker.id,
        workerName: worker.full_name,
        workerRole: roleTitle,
        workerAvatar:
          worker.avatar_url ??
          'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/avatars/3134c0b4-dae0-400c-9903-0f8e6956108e/avatar.jpg?v=20261209',
        status: 'active',
        lastMessage: `Started conversation with ${worker.full_name}`,
        lastTime: timeStr,
        unread: 0,
        messages: [
          {
            id: `m-init-${Date.now()}`,
            senderRole: 'worker',
            type: 'text',
            text: `Hi! I'm ${worker.full_name} (${roleTitle}). Feel free to share photos or ask about availability.`,
            timeLabel: timeStr,
          },
        ],
      };
      persistThreads([created, ...threads]);
      return created;
    },
    [addRecentContact, persistThreads, threads]
  );

  const markThreadRead = useCallback(
    (threadId: string) => {
      const target = threads.find((t) => t.id === threadId);
      if (!target || target.unread === 0) return;
      persistThreads(threads.map((t) => (t.id === threadId ? { ...t, unread: 0 } : t)));
    },
    [persistThreads, threads]
  );

  const sendTextMessage = useCallback(
    (threadId: string, text: string) => {
      const clean = text.trim();
      if (!clean) return;
      const timeStr = nowTimeLabel();
      const msg: ChatMessageItem = {
        id: `m-${Date.now()}`,
        senderRole: 'customer',
        type: 'text',
        text: clean,
        timeLabel: timeStr,
      };
      persistThreads(
        threads.map((t) =>
          t.id === threadId
            ? {
                ...t,
                lastMessage: clean,
                lastTime: timeStr,
                messages: [...t.messages, msg],
              }
            : t
        )
      );
    },
    [persistThreads, threads]
  );

  const sendImageMessage = useCallback(
    (threadId: string, imageUri: string) => {
      const timeStr = nowTimeLabel();
      const msg: ChatMessageItem = {
        id: `m-img-${Date.now()}`,
        senderRole: 'customer',
        type: 'image',
        imageUri,
        timeLabel: timeStr,
      };
      persistThreads(
        threads.map((t) =>
          t.id === threadId
            ? {
                ...t,
                lastMessage: 'Sent a photo',
                lastTime: timeStr,
                messages: [...t.messages, msg],
              }
            : t
        )
      );
    },
    [persistThreads, threads]
  );

  const respondToApproval = useCallback(
    (threadId: string, approvalId: string, decision: 'approved' | 'declined') => {
      const thread = threads.find((t) => t.id === threadId);
      if (!thread) return null;

      let approvalTotal = 0;
      let upfrontSum = 0;
      const nextThreads = threads.map((t) => {
        if (t.id !== threadId) return t;
        const nextMessages = t.messages.map((m) => {
          if (m.type === 'approval_card' && m.approval?.id === approvalId) {
            approvalTotal = m.approval.totalEstimateLkr;
            upfrontSum = m.approval.items.reduce((acc, it) => acc + it.priceLkr, 0);
            return {
              ...m,
              approval: { ...m.approval, status: decision as ApprovalStatus },
            };
          }
          return m;
        });
        return {
          ...t,
          status: 'active' as const,
          lastMessage:
            decision === 'approved'
              ? 'Approved! Job is now Active.'
              : 'Approval request declined.',
          lastTime: nowTimeLabel(),
          messages: nextMessages,
        };
      });
      persistThreads(nextThreads);

      let updatedJob: CustomerJobItem | null = null;
      const nextJobs = jobs.map((j) => {
        if (j.id !== thread.jobId) return j;
        updatedJob = {
          ...j,
          status: decision === 'approved' ? ('in_progress' as JobStatus) : ('cancelled' as JobStatus),
          upfrontMaterialLkr: upfrontSum || j.upfrontMaterialLkr,
          hourlyRateLkr: j.hourlyRateLkr,
          budgetLkr: approvalTotal || j.budgetLkr,
        };
        return updatedJob;
      });
      persistJobs(nextJobs);

      return updatedJob;
    },
    [jobs, persistJobs, persistThreads, threads]
  );

  const sendNegotiation = useCallback(
    (threadId: string, approvalId: string, proposedTotalLkr: number, note: string) => {
      const thread = threads.find((t) => t.id === threadId);
      if (!thread) return;
      const cleanAmount = Math.max(500, Math.round(proposedTotalLkr));
      const timeStr = nowTimeLabel();
      const customerNote = note.trim()
        ? `Counter-offer: ${formatLkrLocal(cleanAmount)} — ${note.trim()}`
        : `Counter-offer sent: ${formatLkrLocal(cleanAmount)}`;
      const agreedTotal = cleanAmount;

      const nextThreads = threads.map((t) => {
        if (t.id !== threadId) return t;
        const targetAppr = t.messages.find(
          (m) => m.type === 'approval_card' && m.approval?.id === approvalId
        )?.approval;
        const updatedItems =
          targetAppr?.items && targetAppr.items.length > 0
            ? targetAppr.items.map((it, idx) =>
                idx === 0
                  ? { ...it, priceLkr: Math.max(0, agreedTotal - (targetAppr?.baseRateLkr ?? agreedTotal)) }
                  : it
              )
            : [];
        const updatedMsgs = t.messages.map((m) =>
          m.type === 'approval_card' && m.approval?.id === approvalId && m.approval
            ? {
                ...m,
                approval: {
                  ...m.approval,
                  items: updatedItems,
                  totalEstimateLkr: agreedTotal,
                },
              }
            : m
        );
        const negotiationMsg: ChatMessageItem = {
          id: `m-neg-${Date.now()}`,
          senderRole: 'customer',
          type: 'text',
          text: customerNote,
          timeLabel: timeStr,
        };
        const workerReplyMsg: ChatMessageItem = {
          id: `m-neg-ack-${Date.now() + 1}`,
          senderRole: 'worker',
          type: 'text',
          text: `Works for me! Updated the approval estimate above to ${formatLkrLocal(agreedTotal)} — tap Approve whenever you are ready.`,
          timeLabel: timeStr,
        };
        return {
          ...t,
          lastMessage: `Updated estimate to ${formatLkrLocal(agreedTotal)}`,
          lastTime: timeStr,
          messages: [...updatedMsgs, negotiationMsg, workerReplyMsg],
        };
      });
      persistThreads(nextThreads);

      const nextJobs = jobs.map((j) =>
        j.id === thread.jobId ? { ...j, budgetLkr: agreedTotal } : j
      );
      persistJobs(nextJobs);
    },
    [jobs, persistJobs, persistThreads, threads]
  );

  const completeCheckout = useCallback(
    (jobId: string, method: PaymentMethod) => {
      const nextJobs = jobs.map((j) => {
        if (j.id !== jobId) return j;
        return {
          ...j,
          status: 'in_progress' as JobStatus,
          paymentMethod: method,
          paymentStatus: (method === 'stripe' ? 'paid' : 'cash_deposited') as PaymentStatus,
        };
      });
      persistJobs(nextJobs);
    },
    [jobs, persistJobs]
  );

  const acceptGigOffer = useCallback(
    async (gigId: string, worker: Worker, quotedLkr: number) => {
      const targetGig = jobs.find((j) => j.id === gigId);
      const roleTitle = worker.category?.name ?? targetGig?.categoryName ?? 'Specialist';
      const nextJobs = jobs.map((j) =>
        j.id === gigId
          ? {
              ...j,
              bookingType: 'direct' as BookingType,
              workerId: worker.id,
              workerName: worker.full_name,
              workerRole: roleTitle,
              workerAvatar: worker.avatar_url,
              hourlyRateLkr: Number(worker.hourly_rate_lkr),
              budgetLkr: quotedLkr,
              status: 'accepted' as JobStatus,
            }
          : j
      );
      if (isUuid(gigId)) {
        void client
          .rpc('respond_gig_offer', {
            p_job_id: gigId,
            p_worker_id: worker.id,
            p_decision: 'accepted',
          })
          .retry(false)
          .then(() => undefined, () => undefined);
      }

      persistJobs(nextJobs);

      const timeStr = nowTimeLabel();
      const newThread: ChatThreadItem = {
        id: `thread-${Date.now()}`,
        jobId: gigId,
        workerId: worker.id,
        workerName: worker.full_name,
        workerRole: roleTitle,
        workerAvatar:
          worker.avatar_url ??
          'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/avatars/3134c0b4-dae0-400c-9903-0f8e6956108e/avatar.jpg?v=20261209',
        status: 'active',
        etaText: `Offer accepted • ${formatLkrLocal(quotedLkr)}`,
        lastMessage: `Accepted offer for ${targetGig?.title ?? 'your gig'}.`,
        lastTime: timeStr,
        unread: 0,
        messages: [
          {
            id: `m-offer-${Date.now()}`,
            senderRole: 'worker',
            type: 'text',
            text: `Thanks for accepting my offer of ${formatLkrLocal(quotedLkr)}! I am ready to confirm the arrival time.`,
            timeLabel: timeStr,
          },
        ],
      };
      persistThreads([newThread, ...threads.filter((t) => t.workerId !== worker.id)]);
      await addRecentContact(worker.id);
      return newThread;
    },
    [addRecentContact, client, jobs, persistJobs, persistThreads, threads]
  );

  const submitReview = useCallback(
    (jobId: string, rating: number, comment: string, tipLkr: number) => {
      const nextJobs = jobs.map((j) =>
        j.id === jobId
          ? {
              ...j,
              status: 'completed' as JobStatus,
              reviewSubmitted: true,
              reviewRating: rating,
              reviewComment: comment,
              tipLkr,
            }
          : j
      );
      persistJobs(nextJobs);
    },
    [jobs, persistJobs]
  );

  const unreadChatCount = useMemo(
    () => threads.reduce((acc, t) => acc + t.unread, 0),
    [threads]
  );

  const value = useMemo<AppStateContextValue>(
    () => ({
      categories,
      workers: workersWithDistance,
      marketplaceLoading,
      marketplaceError,
      refreshMarketplace,
      savedAddresses,
      activeAddress,
      selectAddress,
      addAddress,
      saveHomeAddress,
      removeAddress,
      savedCards,
      addCard,
      updateCard,
      removeCard,
      recentWorkers,
      addRecentContact,
      jobs,
      publicGigs,
      createBooking,
      createGig,
      updateGig,
      toggleGigActive,
      deleteGig,
      cancelBooking,
      acceptGigOffer,
      threads,
      unreadChatCount,
      openOrCreateThreadForWorker,
      markThreadRead,
      sendTextMessage,
      sendImageMessage,
      respondToApproval,
      sendNegotiation,
      completeCheckout,
      submitReview,
      gigOffers,
      submitGigOffer,
      withdrawGigOffer,
    }),
    [
      activeAddress,
      addAddress,
      saveHomeAddress,
      addCard,
      updateCard,
      removeCard,
      addRecentContact,
      categories,
      completeCheckout,
      createBooking,
      createGig,
      updateGig,
      toggleGigActive,
      deleteGig,
      cancelBooking,
      gigOffers,
      jobs,
      publicGigs,
      markThreadRead,
      acceptGigOffer,
      marketplaceError,
      marketplaceLoading,
      openOrCreateThreadForWorker,
      recentWorkers,
      refreshMarketplace,
      removeAddress,
      respondToApproval,
      sendNegotiation,
      savedAddresses,
      savedCards,
      selectAddress,
      sendImageMessage,
      sendTextMessage,
      submitGigOffer,
      submitReview,
      threads,
      unreadChatCount,
      withdrawGigOffer,
      workersWithDistance,
    ]
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used within an AppStateProvider.');
  }
  return ctx;
}
