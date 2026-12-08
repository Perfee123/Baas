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
const THREADS_STORAGE_KEY = 'baas.chatThreads.v3';
const GIG_OFFERS_STORAGE_KEY = 'baas.gigOffers.v1';

const INITIAL_JOBS: CustomerJobItem[] = [
  {
    id: 'job-demo-1',
    workerId: '99759d8f-e8cc-4cf2-a94f-1a25adff2623',
    workerName: 'Saman Kumara',
    workerRole: 'Expert Plumber',
    workerAvatar:
      'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=400&q=80',
    categoryId: '06d6acae-2087-4713-acbf-fa9ec9b04e9b',
    categoryName: 'Plumber',
    bookingType: 'direct',
    title: 'Kitchen Sink U-Bend Pipe Leak',
    description:
      'The kitchen sink drain pipe under the cabinet is leaking heavily whenever the tap runs for more than a few seconds.',
    address: '123 Sample Street, Colombo 05',
    scheduledDateLabel: 'Today',
    scheduledTimeLabel: '10:30 AM',
    hourlyRateLkr: 2000,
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
    workerId: '7f14b210-3a2c-4c8d-9b21-109a3c4d8811',
    workerName: 'Ruwan Perera',
    workerRole: 'Master Electrician',
    workerAvatar:
      'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=400&q=80',
    categoryId: '18f40b21-7a91-4d8e-b3d1-1a92c40e9112',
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
    workerId: '592c2feb-b375-4be2-bfb4-1f2a79935328',
    workerName: 'Dinesh Karunaratne',
    workerRole: 'AC Technician',
    workerAvatar:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
    categoryId: '35052b75-e7ec-4c89-bd8b-b7df92757d1c',
    categoryName: 'AC Technician',
    bookingType: 'direct',
    title: 'Split AC Servicing & Filter Cleaning',
    description:
      'Master bedroom inverter AC unit needs indoor coil wash, drain flush, and refrigerant pressure verification.',
    address: '123 Sample Street, Colombo 05',
    scheduledDateLabel: 'Tomorrow',
    scheduledTimeLabel: '10:00 AM',
    hourlyRateLkr: 2500,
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
    workerId: '8b31e024-5c11-4f9e-8d12-34a1c9b27702',
    workerName: 'Kasun Fernando',
    workerRole: 'Senior Carpenter',
    workerAvatar:
      'https://images.unsplash.com/photo-1534030347209-467a5b0ad3e6?auto=format&fit=crop&w=400&q=80',
    categoryId: '4a901c33-1122-4b55-9c12-7d8e1a22b301',
    categoryName: 'Carpenter',
    bookingType: 'direct',
    title: 'Teak Pantry Cupboard Hinge & Drawer Repair',
    description:
      'Replace two sagging soft-close hinges on the upper pantry cabinet and align the cutlery drawer rail.',
    address: '18 Pedris Road, Colombo 03',
    scheduledDateLabel: 'Fri',
    scheduledTimeLabel: '9:30 AM',
    hourlyRateLkr: 2200,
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
    workerId: '05b64ad6-623e-49ec-a952-b533bf63e854',
    workerName: 'Nimal Jayawardena',
    workerRole: 'Master Plumber',
    workerAvatar:
      'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=80',
    categoryId: '06d6acae-2087-4713-acbf-fa9ec9b04e9b',
    categoryName: 'Plumber',
    bookingType: 'direct',
    title: 'Bathroom Concealed Valve Replacement',
    description: 'Replaced leaking brass angle valve and tested line pressure across all taps.',
    address: '18 Pedris Road, Colombo 03',
    scheduledDateLabel: 'Mon',
    scheduledTimeLabel: '2:00 PM',
    hourlyRateLkr: 2000,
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
    workerId: '2c88f910-12a4-4e33-9b81-5e6f7a8b9c03',
    workerName: 'Chamara Bandara',
    workerRole: 'Exterior Painter',
    workerAvatar:
      'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&w=400&q=80',
    categoryId: '7d55a112-8899-4a01-9f22-3c4d5e6f7a02',
    categoryName: 'Painter',
    bookingType: 'direct',
    title: 'Balcony Waterproofing & Weathercoat',
    description:
      'Scraped flaking monsoon damp patches, applied two coats of elastomeric waterproofing and exterior weathercoat.',
    address: '123 Sample Street, Colombo 05',
    scheduledDateLabel: 'Last Fri',
    scheduledTimeLabel: '9:00 AM',
    hourlyRateLkr: 2200,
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
    workerId: '592c2feb-b375-4be2-bfb4-1f2a79935328',
    workerName: 'Dinesh Karunaratne',
    workerRole: 'AC Technician',
    workerAvatar:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
    categoryId: '35052b75-e7ec-4c89-bd8b-b7df92757d1c',
    categoryName: 'AC Technician',
    bookingType: 'direct',
    title: 'Inverter AC Gas Top-Up & Outdoor Wash',
    description:
      'Pressure-washed outdoor condenser fins, topped up R32 refrigerant, and calibrated thermostat sensor.',
    address: 'Level 12, World Trade Center, Colombo 01',
    scheduledDateLabel: 'Nov 24',
    scheduledTimeLabel: '11:00 AM',
    hourlyRateLkr: 2500,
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
    workerId: '7f14b210-3a2c-4c8d-9b21-109a3c4d8811',
    workerName: 'Ruwan Perera',
    workerRole: 'Master Electrician',
    workerAvatar:
      'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=400&q=80',
    categoryId: '18f40b21-7a91-4d8e-b3d1-1a92c40e9112',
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
    workerId: '8b31e024-5c11-4f9e-8d12-34a1c9b27702',
    workerName: 'Kasun Fernando',
    workerRole: 'Senior Carpenter',
    workerAvatar:
      'https://images.unsplash.com/photo-1534030347209-467a5b0ad3e6?auto=format&fit=crop&w=400&q=80',
    categoryId: '4a901c33-1122-4b55-9c12-7d8e1a22b301',
    categoryName: 'Carpenter',
    bookingType: 'direct',
    title: 'Main Teak Door Planing & Lock Alignment',
    description:
      'Planed swollen lower edge of the front teak door and realigned the mortise strike plate for smooth locking.',
    address: '18 Pedris Road, Colombo 03',
    scheduledDateLabel: 'Nov 10',
    scheduledTimeLabel: '10:00 AM',
    hourlyRateLkr: 2200,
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
    workerId: '99759d8f-e8cc-4cf2-a94f-1a25adff2623',
    workerName: 'Saman Kumara',
    workerRole: 'Expert Plumber',
    workerAvatar:
      'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=400&q=80',
    categoryId: '06d6acae-2087-4713-acbf-fa9ec9b04e9b',
    categoryName: 'Plumber',
    bookingType: 'direct',
    title: 'Outdoor Pressure Pump Check Valve',
    description:
      'Check non-return brass valve on the rooftop water pressure booster and replace worn washer.',
    address: '123 Sample Street, Colombo 05',
    scheduledDateLabel: 'Yesterday',
    scheduledTimeLabel: '3:00 PM',
    hourlyRateLkr: 2000,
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
      'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=400&q=80',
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
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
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
      'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=80',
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
      'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=400&q=80',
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
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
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
      'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&w=400&q=80',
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
  removeAddress: (id: string) => Promise<void>;

  savedCards: SavedCard[];
  addCard: (card: Omit<SavedCard, 'id'>) => Promise<void>;
  updateCard: (id: string, patch: Partial<Omit<SavedCard, 'id'>>) => Promise<void>;
  removeCard: (id: string) => Promise<void>;


  recentWorkers: Worker[];
  addRecentContact: (workerId: string) => Promise<void>;

  jobs: CustomerJobItem[];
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

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const { profile, sessionId } = useAuth();
  const profileId = profile?.id ?? 'guest';
  return <ScopedAppStateProvider key={`${sessionId ?? 'guest'}:${profileId}`} profileId={profileId}>{children}</ScopedAppStateProvider>;
}

function ScopedAppStateProvider({ children, profileId }: { children: React.ReactNode; profileId: string }) {
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [marketplaceLoading, setMarketplaceLoading] = useState(true);
  const [marketplaceError, setMarketplaceError] = useState<string | null>(null);

  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>(DEFAULT_ADDRESSES);
  const [activeAddressId, setActiveAddressId] = useState<string>(DEFAULT_ADDRESSES[0].id);
  const [savedCards, setSavedCards] = useState<SavedCard[]>(DEFAULT_CARDS);
  const [recentContactIds, setRecentContactIds] = useState<string[]>([]);
  const [jobs, setJobs] = useState<CustomerJobItem[]>(INITIAL_JOBS);
  const [threads, setThreads] = useState<ChatThreadItem[]>([]);
  const [gigOffers, setGigOffers] = useState<GigOfferItem[]>(INITIAL_GIG_OFFERS);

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

      setCategories((catRes.data as ServiceCategory[]) ?? []);
      setWorkers((workerRes.data as Worker[]) ?? []);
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
  }, []);

  useEffect(() => {
    void refreshMarketplace();

    void Promise.all([
      getSavedAddresses(profileId),
      getActiveAddressId(profileId),
      getSavedCards(profileId),
      getRecentContactIds(profileId),
      AsyncStorage.getItem(accountStorageKey(profileId, JOBS_STORAGE_KEY)),
      AsyncStorage.getItem(accountStorageKey(profileId, THREADS_STORAGE_KEY)),
      AsyncStorage.getItem(GIG_OFFERS_STORAGE_KEY),
    ])
      .then(([addrs, activeId, cards, recentIds, rawJobs, rawThreads, rawOffers]) => {
        setSavedAddresses(addrs.length > 0 ? addrs : DEFAULT_ADDRESSES);
        setActiveAddressId(activeId);
        setSavedCards(cards.length > 0 ? cards : DEFAULT_CARDS);
        setRecentContactIds(recentIds);
        if (rawJobs) {
          try {
            const parsed = JSON.parse(rawJobs) as CustomerJobItem[];
            if (Array.isArray(parsed) && parsed.length > 0) setJobs(parsed);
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
            if (Array.isArray(parsed) && parsed.length > 0) setGigOffers(parsed);
          } catch {
            // keep default
          }
        }
      })
      .catch(() => {
        // Keep in-memory defaults if local storage is unavailable
      });
  }, [profileId, refreshMarketplace]);

  const persistJobs = useCallback((next: CustomerJobItem[]) => {
    setJobs(next);
    void AsyncStorage.setItem(accountStorageKey(profileId, JOBS_STORAGE_KEY), JSON.stringify(next)).catch(() => {
      // Non-fatal persistence error
    });
  }, [profileId]);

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
      return nextOffer;
    },
    [gigOffers, persistGigOffers]
  );

  const withdrawGigOffer = useCallback(
    (gigId: string, workerId: string) => {
      persistGigOffers(
        gigOffers.filter((o) => !(o.gigId === gigId && o.workerId === workerId))
      );
    },
    [gigOffers, persistGigOffers]
  );

  const activeAddress = useMemo(
    () => savedAddresses.find((a) => a.id === activeAddressId) ?? savedAddresses[0] ?? DEFAULT_ADDRESSES[0],
    [activeAddressId, savedAddresses]
  );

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
          'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=400&q=80',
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
      const newGig: CustomerJobItem = {
        id: `gig-${Date.now()}`,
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
    [jobs, persistJobs]
  );

  const toggleGigActive = useCallback(
    (gigId: string) => {
      const next = jobs.map((j) =>
        j.id === gigId ? { ...j, isGigPaused: !j.isGigPaused } : j
      );
      persistJobs(next);
    },
    [jobs, persistJobs]
  );

  const deleteGig = useCallback(
    (gigId: string) => {
      persistJobs(jobs.filter((j) => j.id !== gigId));
    },
    [jobs, persistJobs]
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
          'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=400&q=80',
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
          'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=400&q=80',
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
    [addRecentContact, jobs, persistJobs, persistThreads, threads]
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
      workers,
      marketplaceLoading,
      marketplaceError,
      refreshMarketplace,
      savedAddresses,
      activeAddress,
      selectAddress,
      addAddress,
      removeAddress,
      savedCards,
      addCard,
      updateCard,
      removeCard,
      recentWorkers,
      addRecentContact,
      jobs,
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
      workers,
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
