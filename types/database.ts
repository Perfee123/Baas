export type UserRole = 'customer' | 'worker' | 'admin';

export type BookingType = 'direct' | 'public_post';

export type DirectBookingStatus =
  | 'discussing'
  | 'awaiting_deposit'
  | 'confirmed'
  | 'in_progress'
  | 'awaiting_customer_confirmation'
  | 'awaiting_balance'
  | 'completed'
  | 'cancelled'
  | 'rejected'
  | 'disputed';

export interface WorkerPortfolioItem {
  url: string;
  title?: string | null;
  description: string;
}

export interface DirectBookingParticipant {
  job_id: string;
  customer_name: string | null;
  customer_avatar_url: string | null;
  worker_name: string | null;
  worker_avatar_url: string | null;
  worker_category_name: string | null;
}

export interface DirectBookingSummary {
  id: string;
  title: string;
  request_worker_name: string;
  issue_description: string;
  area: string;
  scheduled_for: string | null;
  status: DirectBookingStatus;
  worker_accepted_at: string | null;
  updated_at: string;
}

export interface BookingQuotation {
  id: string;
  version: number;
  total_lkr: number;
  deposit_minor_units?: number | null;
  work_description: string;
  duration_minutes: number;
  proposed_schedule: string | null;
  notes: string | null;
  decision: 'accepted' | 'declined' | null;
  responded_at: string | null;
  created_at: string;
}

export type SimulatedPaymentStage = 'deposit' | 'balance';
export type SimulatedPaymentOutcome = 'succeeded' | 'failed';

export interface DirectBookingPayment {
  status: PaymentStatus;
  quotation_version: number | null;
  total_minor_units: number | null;
  deposit_minor_units: number | null;
  balance_minor_units: number | null;
  deposit_paid: boolean;
}

export interface SimulatedPaymentTransaction {
  id: string;
  quotation_version: number;
  stage: SimulatedPaymentStage;
  amount_minor_units: number;
  outcome: SimulatedPaymentOutcome;
  is_simulated: true;
  created_at: string;
}

export type DirectBookingAction =
  | 'accept_request'
  | 'reject_request'
  | 'cancel_request'
  | 'submit_quotation'
  | 'accept_quotation'
  | 'decline_quotation'
  | 'start_work'
  | 'finish_work'
  | 'confirm_work'
  | 'send_message';

export type ContactPreference = 'in_app' | 'phone' | 'whatsapp';

export interface DirectBookingSnapshot {
  job: DirectBookingSummary & {
    customer_id: string;
    worker_id: string | null;
    rejection_reason: string | null;
    shared_issue_photos: string[];
    contact_preference?: ContactPreference | null;
    arrived_at?: string | null;
  };
  address: string | null;
  customer_profile?: {
    full_name: string | null;
    avatar_url: string | null;
    area: string | null;
    contact_preference?: ContactPreference | null;
    phone?: string | null;
    member_since?: string | null;
    completed_bookings?: number;
  } | null;
  worker_profile?: {
    id: string;
    full_name: string | null;
    avatar_url: string | null;
    location_area: string | null;
    category_name: string | null;
    rating: number | null;
    hourly_rate_lkr: number | null;
    is_verified: boolean;
    completed_jobs: number | null;
  } | null;
  payment?: DirectBookingPayment;
  review?: {
    id: string;
    rating: number;
    comment: string | null;
    created_at: string;
  } | null;
  quotations: BookingQuotation[];
  events: {
    id: string;
    actor_role: 'worker' | 'customer' | 'system';
    action: Exclude<DirectBookingAction, 'send_message'> | 'request_created'
      | 'simulated_deposit_succeeded' | 'simulated_balance_succeeded';
    created_at: string;
  }[];
}

export type JobStatus =
  | 'open'
  | 'pending_approval'
  | 'accepted'
  | 'in_progress'
  | 'awaiting_completion'
  | 'completed'
  | 'cancelled';

export type PaymentMethod = 'stripe' | 'cash';

export type PaymentStatus = 'unpaid' | 'upfront_paid' | 'partially_paid' | 'paid' | 'cash_deposited';

export type ApprovalStatus = 'pending' | 'approved' | 'declined' | 'superseded';

export type MessageType = 'text' | 'image' | 'approval_card' | 'status_update';

export interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  home_address: string | null;
  avatar_url: string | null;
  role: UserRole;
  role_selected: boolean;
  onboarding_completed: boolean;
  customer_onboarding_retained: boolean;
  worker_onboarding_retained: boolean;
  created_at: string;
  updated_at: string;
}

export interface ServiceCategory {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  icon_name: string | null;
  base_hourly_rate_lkr: number;
  supports_half_hour: boolean;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export interface WorkerDaySchedule {
  enabled: boolean;
  start: string;
  end: string;
}

export interface WorkerWorkingHours {
  monFri: WorkerDaySchedule;
  saturday: WorkerDaySchedule;
  sunday: WorkerDaySchedule;
}

export interface Worker {
  id: string;
  user_id: string | null;
  full_name: string;
  category_id: string;
  hourly_rate_lkr: number;
  rating: number;
  completed_jobs: number;
  distance_km: number;
  location_area: string;
  work_places?: string[];
  working_hours?: WorkerWorkingHours | null;
  years_experience?: string | null;
  phone: string | null;
  avatar_url: string | null;
  is_verified: boolean;
  is_available: boolean;
  bio: string;
  portfolio_urls: string[];
  portfolio_items?: WorkerPortfolioItem[] | null;
  created_at: string;
  updated_at: string;
  category?: ServiceCategory;
}

export type DirectoryWorker = Omit<Worker, 'user_id' | 'phone'>;

export interface Job {
  id: string;
  customer_id: string;
  worker_id: string | null;
  category_id: string;
  booking_type: BookingType;
  title: string;
  description: string;
  address: string;
  area: string | null;
  status: JobStatus;
  scheduled_for: string | null;
  arrived_at: string | null;
  completed_at: string | null;
  hourly_rate_lkr: number;
  supports_half_hour: boolean;
  upfront_requested_lkr: number;
  total_amount_lkr: number | null;
  payment_method: PaymentMethod | null;
  payment_status: PaymentStatus;
  stripe_payment_intent_id: string | null;
  cash_deposit_receipt_url: string | null;
  customer_marked_done: boolean;
  worker_marked_done: boolean;
  photo_urls: string[];
  created_at: string;
  updated_at: string;
}

export interface JobApproval {
  id: string;
  job_id: string;
  worker_id: string;
  customer_id: string;
  proposed_hourly_rate_lkr: number;
  upfront_material_amount_lkr: number;
  upfront_material_reason: string | null;
  estimated_hours: number | null;
  notes: string | null;
  status: ApprovalStatus;
  responded_at: string | null;
  created_at: string;
}

export interface Message {
  id: string;
  job_id: string;
  sender_id: string;
  sender_role: 'customer' | 'worker' | 'system';
  message_type: MessageType;
  body: string | null;
  media_url: string | null;
  approval_id: string | null;
  read_at: string | null;
  created_at: string;
}

export interface Review {
  id: string;
  job_id: string;
  customer_id: string;
  worker_id: string;
  rating: number;
  comment: string | null;
  tip_lkr: number;
  created_at: string;
}
