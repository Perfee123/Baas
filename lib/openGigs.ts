import type { CustomerJobItem } from '@/context/AppStateContext';
import {
  calculateDistanceKm,
  matchesSearchQuery,
  tryResolveAreaCoordinates,
} from '@/utils/locationCoords';
import type { ContactPreference } from '@/types/database';

export type GigUrgency = 'normal' | 'urgent' | 'emergency';
export type GigSortOption = 'priority' | 'budget_high' | 'nearest';

export const WORKER_GIG_RADIUS_KM = 15;

export interface OpenCustomerGig {
  id: string;
  title: string;
  description: string;
  categorySlug: string;
  categoryName: string;
  area: string;
  address: string;
  distanceKm: number;
  distanceResolved?: boolean;
  budgetMinLkr: number;
  budgetMaxLkr: number;
  priorityBoostLkr: number;
  timelineLabel: string;
  urgency: GigUrgency;
  contactPreference: ContactPreference;
  customerName: string;
  customerPhone: string;
  customerVerified: boolean;
  customerCompletedJobs: number;
  postedAgoLabel: string;
  postedAtMs: number;
  responsesCount: number;
  photoUrls: string[];
  notes?: string;
}

const NOW_MS = Date.now();
const HOUR_MS = 3_600_000;

export const DUMMY_OPEN_GIGS: OpenCustomerGig[] = [
  {
    id: 'open-gig-sl-2',
    title: 'Burst Bathroom Concealed Valve & Mixer Leak',
    description:
      'Water is seeping behind the master bathroom wall tile whenever the main overhead tank valve is open. Need urgent leak isolation, wall mixer inspection, and washer/cartridge replacement today.',
    categorySlug: 'plumber',
    categoryName: 'Plumber',
    area: 'Nugegoda',
    address: '42 High Level Road, Nugegoda',
    distanceKm: 1.9,
    budgetMinLkr: 4500,
    budgetMaxLkr: 7000,
    priorityBoostLkr: 1000,
    timelineLabel: 'Immediate / Today',
    urgency: 'emergency',
    contactPreference: 'phone',
    customerName: 'Dilani Jayasinghe',
    customerPhone: '+94772345672',
    customerVerified: true,
    customerCompletedJobs: 11,
    postedAgoLabel: '18 mins ago',
    postedAtMs: NOW_MS - 0.3 * HOUR_MS,
    responsesCount: 1,
    photoUrls: [
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/worker-portfolio/e24de9e1-6df4-4866-a336-b4add66b91d0/work-1.jpg?v=20261209',
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/worker-portfolio/11000001-0001-4000-8000-000000000012/work-1.jpg?v=20261209',
    ],
    notes: 'Gate keypad access ready. Please bring PTFE tape and spare 15mm brass angle valves.',
  },
  {
    id: 'open-gig-sl-7',
    title: 'Main Distribution Board Tripping After Rain',
    description:
      'RCCB trip switch keeps cutting power to the ground floor kitchen sockets after heavy rain. Suspect moisture inside the outdoor porch floodlight conduit or a faulty 32A breaker.',
    categorySlug: 'electrician',
    categoryName: 'Electrician',
    area: 'Rajagiriya',
    address: '19 Nawala Road, Rajagiriya',
    distanceKm: 2.4,
    budgetMinLkr: 4000,
    budgetMaxLkr: 6500,
    priorityBoostLkr: 1000,
    timelineLabel: 'ASAP Today',
    urgency: 'emergency',
    contactPreference: 'whatsapp',
    customerName: 'Suresh De Silva',
    customerPhone: '+94778901234',
    customerVerified: true,
    customerCompletedJobs: 7,
    postedAgoLabel: '22 mins ago',
    postedAtMs: NOW_MS - 0.36 * HOUR_MS,
    responsesCount: 2,
    photoUrls: [
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/worker-portfolio/3134c0b4-dae0-400c-9903-0f8e6956108e/work-1.jpg?v=20261209',
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/worker-portfolio/11000001-0001-4000-8000-000000000018/work-1.jpg?v=20261209',
    ],
    notes: 'Bring an insulation tester / multimeter and spare Orange 32A MCB if available.',
  },
  {
    id: 'open-gig-sl-1',
    title: 'Ceiling Fan & LED Track Light Installation',
    description:
      'Need to mount two KDK ceiling fans with wall speed regulators and wire one 4-spot LED track rail in the dining room ceiling slab.',
    categorySlug: 'electrician',
    categoryName: 'Electrician',
    area: 'Colombo 05',
    address: '88 Havelock Road, Colombo 05',
    distanceKm: 1.4,
    budgetMinLkr: 4500,
    budgetMaxLkr: 6500,
    priorityBoostLkr: 500,
    timelineLabel: 'Today, 4:00 PM',
    urgency: 'urgent',
    contactPreference: 'whatsapp',
    customerName: 'Kavinda Perera',
    customerPhone: '+94771234561',
    customerVerified: true,
    customerCompletedJobs: 6,
    postedAgoLabel: '35 mins ago',
    postedAtMs: NOW_MS - 0.6 * HOUR_MS,
    responsesCount: 2,
    photoUrls: [
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/worker-portfolio/3134c0b4-dae0-400c-9903-0f8e6956108e/work-2.jpg?v=20261209',
    ],
    notes: 'Fans and LED track rail already purchased in boxes. 8ft ladder is at home.',
  },
  {
    id: 'open-gig-sl-8',
    title: 'Inverter AC Not Cooling & Outdoor Fan Loud',
    description:
      'Bedroom 18,000 BTU LG inverter AC blows room-temperature air and the outdoor compressor shuts off after 3 minutes. Needs gas pressure check, capacitor test, and outdoor condenser wash.',
    categorySlug: 'ac-technician',
    categoryName: 'AC Technician',
    area: 'Dehiwala',
    address: '15 Station Road, Dehiwala',
    distanceKm: 3.1,
    budgetMinLkr: 5000,
    budgetMaxLkr: 8500,
    priorityBoostLkr: 500,
    timelineLabel: 'Today, before 6:30 PM',
    urgency: 'urgent',
    contactPreference: 'phone',
    customerName: 'Fathima Nazeer',
    customerPhone: '+94779123456',
    customerVerified: true,
    customerCompletedJobs: 9,
    postedAgoLabel: '50 mins ago',
    postedAtMs: NOW_MS - 0.85 * HOUR_MS,
    responsesCount: 1,
    photoUrls: [
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/worker-portfolio/91a72f92-10de-410c-8961-8b0a56724d77/work-2.jpg?v=20261209',
    ],
  },
  {
    id: 'open-gig-sl-6',
    title: '2-Bedroom Apartment Post-Move Deep Clean',
    description:
      'Full kitchen grease scrub, two bathroom descaling, balcony sliding glass door wash, wardrobe wipe-down, and floor steam mop before family moves in tomorrow morning.',
    categorySlug: 'cleaner',
    categoryName: 'Cleaner',
    area: 'Mount Lavinia',
    address: '27 Hotel Road, Mount Lavinia',
    distanceKm: 4.5,
    budgetMinLkr: 6500,
    budgetMaxLkr: 9000,
    priorityBoostLkr: 500,
    timelineLabel: 'Tomorrow, 8:30 AM',
    urgency: 'urgent',
    contactPreference: 'in_app',
    customerName: 'Ashan Wijesekera',
    customerPhone: '+94776789016',
    customerVerified: true,
    customerCompletedJobs: 4,
    postedAgoLabel: '1 hr ago',
    postedAtMs: NOW_MS - 1.2 * HOUR_MS,
    responsesCount: 2,
    photoUrls: [
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/worker-portfolio/11000001-0001-4000-8000-000000000019/work-2.jpg?v=20261209',
    ],
  },
  {
    id: 'open-gig-sl-9',
    title: 'Overhead Water Tank Float Valve & Pump Timer',
    description:
      'Roof tank keeps overflowing every evening because the brass ball float valve is stuck. Also want a heavy-duty timer switch installed near the ground-floor well pump.',
    categorySlug: 'plumber',
    categoryName: 'Plumber',
    area: 'Maharagama',
    address: '104 Wattegedara Road, Maharagama',
    distanceKm: 5.2,
    budgetMinLkr: 3500,
    budgetMaxLkr: 5000,
    priorityBoostLkr: 500,
    timelineLabel: 'Today Evening',
    urgency: 'urgent',
    contactPreference: 'whatsapp',
    customerName: 'Pradeep Kumara',
    customerPhone: '+94770981234',
    customerVerified: true,
    customerCompletedJobs: 3,
    postedAgoLabel: '1.5 hrs ago',
    postedAtMs: NOW_MS - 1.5 * HOUR_MS,
    responsesCount: 1,
    photoUrls: [
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/worker-portfolio/16a48056-cb83-4e74-885e-f7305de31143/work-1.jpg?v=20261209',
    ],
  },
  {
    id: 'open-gig-sl-3',
    title: 'Split AC Indoor Coil Wash & Drain Unblock',
    description:
      '12,000 BTU inverter unit is dripping condensation onto the living room wall. Needs pressure coil wash bag clean and drain line flush.',
    categorySlug: 'ac-technician',
    categoryName: 'AC Technician',
    area: 'Battaramulla',
    address: '61 Pannipitiya Road, Battaramulla',
    distanceKm: 3.8,
    budgetMinLkr: 4000,
    budgetMaxLkr: 5200,
    priorityBoostLkr: 0,
    timelineLabel: 'Tomorrow, 2:00 PM',
    urgency: 'normal',
    contactPreference: 'whatsapp',
    customerName: 'Roshan Silva',
    customerPhone: '+94773456783',
    customerVerified: true,
    customerCompletedJobs: 5,
    postedAgoLabel: '2 hrs ago',
    postedAtMs: NOW_MS - 2 * HOUR_MS,
    responsesCount: 3,
    photoUrls: [
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/worker-portfolio/91a72f92-10de-410c-8961-8b0a56724d77/work-1.jpg?v=20261209',
    ],
  },
  {
    id: 'open-gig-sl-4',
    title: 'Teak Pantry Hinges & Soft-Close Rail Repair',
    description:
      'Three upper pantry cabinet doors have loosened screws in the hinges and one cutlery drawer telescoping runner needs replacement with heavy-duty soft-close slides.',
    categorySlug: 'carpenter',
    categoryName: 'Carpenter',
    area: 'Colombo 03',
    address: '18 Pedris Road, Colombo 03',
    distanceKm: 2.1,
    budgetMinLkr: 3500,
    budgetMaxLkr: 5500,
    priorityBoostLkr: 0,
    timelineLabel: 'This Weekend',
    urgency: 'normal',
    contactPreference: 'phone',
    customerName: 'Tharini Senanayake',
    customerPhone: '+94774567894',
    customerVerified: true,
    customerCompletedJobs: 8,
    postedAgoLabel: '3 hrs ago',
    postedAtMs: NOW_MS - 3 * HOUR_MS,
    responsesCount: 1,
    photoUrls: [
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/worker-portfolio/511606d3-8ccf-4810-b79e-62dbda3e8e47/work-1.jpg?v=20261209',
    ],
  },
  {
    id: 'open-gig-sl-5',
    title: 'Living Room Accent Wall Damp Prep & Repaint',
    description:
      'Scrape minor monsoon bubbling near skirting board, apply exterior sealer primer, skim-coat smooth, and apply two coats of Dulux matte emulsion on a 14ft x 10ft wall.',
    categorySlug: 'painter',
    categoryName: 'Painter',
    area: 'Dehiwala',
    address: '92 Hill Street, Dehiwala',
    distanceKm: 3.4,
    budgetMinLkr: 8500,
    budgetMaxLkr: 12500,
    priorityBoostLkr: 0,
    timelineLabel: 'Flexible this week',
    urgency: 'normal',
    contactPreference: 'whatsapp',
    customerName: 'Nadeesha Fernando',
    customerPhone: '+94775678905',
    customerVerified: true,
    customerCompletedJobs: 4,
    postedAgoLabel: '4 hrs ago',
    postedAtMs: NOW_MS - 4 * HOUR_MS,
    responsesCount: 4,
    photoUrls: [
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/worker-portfolio/6a6cdeff-f408-4828-8764-e5220107705a/work-1.jpg?v=20261209',
    ],
  },
  {
    id: 'open-gig-sl-10',
    title: 'Garden Boundary Hedge Trim & Monsoon Clearout',
    description:
      'Trim 40ft bougainvillea hedge, edge the front buffalo-grass lawn (~6 perches), clear coconut fronds, and bag garden waste neatly.',
    categorySlug: 'gardener',
    categoryName: 'Gardener',
    area: 'Kotte',
    address: '14 Mission Road, Sri Jayawardenepura Kotte',
    distanceKm: 3.6,
    budgetMinLkr: 3500,
    budgetMaxLkr: 5000,
    priorityBoostLkr: 0,
    timelineLabel: 'Saturday Morning',
    urgency: 'normal',
    contactPreference: 'in_app',
    customerName: 'Mahesh Gunasekara',
    customerPhone: '+94776654321',
    customerVerified: true,
    customerCompletedJobs: 2,
    postedAgoLabel: '5 hrs ago',
    postedAtMs: NOW_MS - 5 * HOUR_MS,
    responsesCount: 0,
    photoUrls: [
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/worker-portfolio/7df82450-5291-42cd-83e0-9c4bfffd1203/work-1.jpg?v=20261209',
    ],
  },
  {
    id: 'open-gig-sl-11',
    title: 'Balcony Floor Tile Regrouting & Terrace Seal',
    description:
      'Water seeps through hairline cracks between 12 outdoor porcelain tiles on the upper balcony. Need grout raking, epoxy waterproof grouting, and perimeter silicone sealing.',
    categorySlug: 'contractor',
    categoryName: 'Contractor',
    area: 'Colombo 07',
    address: '33 Ward Place, Colombo 07',
    distanceKm: 2.0,
    budgetMinLkr: 9000,
    budgetMaxLkr: 14000,
    priorityBoostLkr: 0,
    timelineLabel: 'Next Monday, 9:00 AM',
    urgency: 'normal',
    contactPreference: 'whatsapp',
    customerName: 'Anushka Wickramasinghe',
    customerPhone: '+94773322110',
    customerVerified: true,
    customerCompletedJobs: 10,
    postedAgoLabel: '6 hrs ago',
    postedAtMs: NOW_MS - 6 * HOUR_MS,
    responsesCount: 2,
    photoUrls: [
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/worker-portfolio/fe7cd807-8637-4e08-adfc-03d2920d3f7c/work-1.jpg?v=20261209',
    ],
  },
  {
    id: 'open-gig-sl-12',
    title: 'Smart Lock & Main Teak Door Alignment',
    description:
      'Install Samsung push-pull digital door lock on existing 45mm teak main door and plane slightly swollen bottom corner for silent latch closing.',
    categorySlug: 'carpenter',
    categoryName: 'Carpenter',
    area: 'Colombo 06',
    address: '51 Wellawatte Marine Drive, Colombo 06',
    distanceKm: 2.8,
    budgetMinLkr: 5500,
    budgetMaxLkr: 8000,
    priorityBoostLkr: 0,
    timelineLabel: 'Sunday Afternoon',
    urgency: 'normal',
    contactPreference: 'phone',
    customerName: 'Imran Cassim',
    customerPhone: '+94775544332',
    customerVerified: true,
    customerCompletedJobs: 6,
    postedAgoLabel: 'Yesterday',
    postedAtMs: NOW_MS - 18 * HOUR_MS,
    responsesCount: 1,
    photoUrls: [
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/worker-portfolio/511606d3-8ccf-4810-b79e-62dbda3e8e47/work-2.jpg?v=20261209',
    ],
  },
  {
    id: 'open-gig-sl-13',
    title: 'Solar Inverter Changeover & Kitchen 15A Line',
    description:
      'Wire a dedicated 32A manual changeover switch next to the main DB and pull a fresh 4mm cable for the kitchen induction cooker.',
    categorySlug: 'electrician',
    categoryName: 'Electrician',
    area: 'Colombo 02',
    address: '42 Park Street, Colombo 02',
    distanceKm: 1.6,
    budgetMinLkr: 5500,
    budgetMaxLkr: 8000,
    priorityBoostLkr: 500,
    timelineLabel: 'Today, 5:00 PM',
    urgency: 'urgent',
    contactPreference: 'whatsapp',
    customerName: 'Dulketh Dinhas',
    customerPhone: '+94771122334',
    customerVerified: true,
    customerCompletedJobs: 8,
    postedAgoLabel: '40 mins ago',
    postedAtMs: NOW_MS - 0.65 * HOUR_MS,
    responsesCount: 1,
    photoUrls: [
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/worker-portfolio/11000001-0001-4000-8000-000000000011/work-1.jpg?v=20261209',
    ],
  },
  {
    id: 'open-gig-sl-14',
    title: '2x Split AC Chemical Coil Wash & Gas Check',
    description:
      'Deep chemical wash for two 18,000 BTU inverter units in Colombo 04. Must bring indoor wash bag and pressure washer.',
    categorySlug: 'ac-technician',
    categoryName: 'AC Technician',
    area: 'Colombo 04',
    address: '19 Vajira Road, Colombo 04',
    distanceKm: 2.2,
    budgetMinLkr: 6500,
    budgetMaxLkr: 9000,
    priorityBoostLkr: 500,
    timelineLabel: 'Tomorrow, 10:30 AM',
    urgency: 'urgent',
    contactPreference: 'phone',
    customerName: 'Hasitha Perera',
    customerPhone: '+94774455667',
    customerVerified: true,
    customerCompletedJobs: 5,
    postedAgoLabel: '2 hrs ago',
    postedAtMs: NOW_MS - 2.2 * HOUR_MS,
    responsesCount: 2,
    photoUrls: [
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/worker-portfolio/11000001-0001-4000-8000-000000000013/work-1.jpg?v=20261209',
    ],
  },
  {
    id: 'open-gig-sl-15',
    title: 'Boundary Wall Gate Welding & Rust Primer Coat',
    description:
      'Re-weld sagging lower hinge on 12ft steel sliding gate, grind surface rust, and apply red-oxide anti-corrosion primer.',
    categorySlug: 'contractor',
    categoryName: 'Contractor',
    area: 'Moratuwa',
    address: '75 Galle Road, Moratuwa',
    distanceKm: 6.4,
    budgetMinLkr: 6000,
    budgetMaxLkr: 9500,
    priorityBoostLkr: 0,
    timelineLabel: 'This Friday',
    urgency: 'normal',
    contactPreference: 'in_app',
    customerName: 'Chaminda Silva',
    customerPhone: '+94779988776',
    customerVerified: true,
    customerCompletedJobs: 4,
    postedAgoLabel: '7 hrs ago',
    postedAtMs: NOW_MS - 7 * HOUR_MS,
    responsesCount: 1,
    photoUrls: [
      'https://wtqiciatreddlwwjdgrk.supabase.co/storage/v1/object/public/worker-portfolio/11000001-0001-4000-8000-000000000017/work-1.jpg?v=20261209',
    ],
  },
];

export const URGENCY_WEIGHT: Record<GigUrgency, number> = {
  emergency: 3,
  urgent: 2,
  normal: 1,
};

function extractShortArea(address: string) {
  const parts = address
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  return parts[parts.length - 1] || address;
}

export function buildWorkerOpenGigs(
  customerJobs: CustomerJobItem[],
  workerArea?: string | null
): OpenCustomerGig[] {
  const workerCoords = tryResolveAreaCoordinates(workerArea);
  const userGigs: OpenCustomerGig[] = customerJobs
    .filter((job) => job.bookingType === 'public_post' && job.status === 'open' && !job.isGigPaused)
    .map((job, idx) => {
      const budget = job.budgetLkr ?? Math.round(job.hourlyRateLkr * Math.max(1, job.estimatedHours));
      const prefRaw = job.scheduledTimeLabel.toLowerCase();
      const contactPreference: ContactPreference = prefRaw.includes('whatsapp')
        ? 'whatsapp'
        : prefRaw.includes('phone') || prefRaw.includes('call')
          ? 'phone'
          : 'in_app';
      const urgency: GigUrgency =
        job.priorityBoostLkr >= 1000 ? 'emergency' : job.priorityBoostLkr > 0 ? 'urgent' : 'normal';
      const createdMs = Date.parse(job.createdAt);
      const gigCoords = tryResolveAreaCoordinates(job.address);
      const distanceResolved = Boolean(workerCoords && gigCoords);
      const distanceKm =
        workerCoords && gigCoords
          ? calculateDistanceKm(workerCoords, gigCoords)
          : Number((1.2 + (idx % 4) * 0.6).toFixed(1));
      return {
        id: job.id,
        title: job.title,
        description: job.description,
        categorySlug: job.categoryName.toLowerCase().replace(/\s+/g, '-'),
        categoryName: job.categoryName,
        area: extractShortArea(job.address),
        address: job.address,
        distanceKm,
        distanceResolved,
        budgetMinLkr: budget,
        budgetMaxLkr: Math.round(budget * 1.2),
        priorityBoostLkr: job.priorityBoostLkr,
        timelineLabel: job.scheduledDateLabel,
        urgency,
        contactPreference,
        customerName: 'Baas Customer',
        customerPhone: '+94770000101',
        customerVerified: true,
        customerCompletedJobs: 3,
        postedAgoLabel: 'Just now',
        postedAtMs: Number.isFinite(createdMs) ? createdMs : Date.now(),
        responsesCount: 0,
        photoUrls: job.photoUrls ?? [],
      };
    });

  // Always prioritize Emergency -> Urgent -> Normal by default
  return userGigs.sort((a, b) => {
    const urgDiff = URGENCY_WEIGHT[b.urgency] - URGENCY_WEIGHT[a.urgency];
    if (urgDiff !== 0) return urgDiff;
    return b.postedAtMs - a.postedAtMs;
  });
}

export function sortAndFilterWorkerGigs(
  gigs: OpenCustomerGig[],
  options: {
    search?: string;
    categorySlug?: string;
    myTradeSlugs?: string[];
    myTradeOnly?: boolean;
    urgencyFilter?: 'all' | 'urgent_plus' | GigUrgency;
    sortBy?: GigSortOption;
    maxDistanceKm?: number;
  }
): OpenCustomerGig[] {
  const maxKm = options.maxDistanceKm ?? WORKER_GIG_RADIUS_KM;
  const q = (options.search ?? '').trim().toLowerCase();
  const tradeSet = new Set((options.myTradeSlugs ?? []).map((s) => s.toLowerCase()));
  const filtered = gigs.filter((gig) => {
    if (gig.distanceResolved && gig.distanceKm > maxKm) {
      return false;
    }
    if (options.myTradeOnly && tradeSet.size > 0 && !tradeSet.has(gig.categorySlug.toLowerCase())) {
      return false;
    }
    if (options.categorySlug && options.categorySlug !== 'all' && gig.categorySlug !== options.categorySlug) {
      return false;
    }
    if (options.urgencyFilter === 'urgent_plus' && gig.urgency === 'normal') {
      return false;
    }
    if (
      options.urgencyFilter &&
      options.urgencyFilter !== 'all' &&
      options.urgencyFilter !== 'urgent_plus' &&
      gig.urgency !== options.urgencyFilter
    ) {
      return false;
    }
    if (!q) return true;
    return matchesSearchQuery(q, [
      gig.title,
      gig.description,
      gig.area,
      gig.address,
      gig.categoryName,
      gig.customerName,
    ]);
  });

  const sortBy = options.sortBy ?? 'priority';
  return [...filtered].sort((a, b) => {
    if (sortBy === 'budget_high') {
      const budgetDiff = b.budgetMaxLkr + b.priorityBoostLkr - (a.budgetMaxLkr + a.priorityBoostLkr);
      if (budgetDiff !== 0) return budgetDiff;
      return URGENCY_WEIGHT[b.urgency] - URGENCY_WEIGHT[a.urgency];
    }
    if (sortBy === 'nearest') {
      const distDiff = a.distanceKm - b.distanceKm;
      if (distDiff !== 0) return distDiff;
      return URGENCY_WEIGHT[b.urgency] - URGENCY_WEIGHT[a.urgency];
    }
    // Priority First: Emergency -> Urgent -> Normal, then worker's own trade match, then newest
    const urgDiff = URGENCY_WEIGHT[b.urgency] - URGENCY_WEIGHT[a.urgency];
    if (urgDiff !== 0) return urgDiff;
    if (tradeSet.size > 0) {
      const aMatch = tradeSet.has(a.categorySlug.toLowerCase()) ? 1 : 0;
      const bMatch = tradeSet.has(b.categorySlug.toLowerCase()) ? 1 : 0;
      if (bMatch !== aMatch) return bMatch - aMatch;
    }
    return b.postedAtMs - a.postedAtMs;
  });
}
