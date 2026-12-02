export type UserRole = 'customer' | 'worker' | 'admin';

export type BookingType = 'direct' | 'public_post';

export type JobStatus =
  | 'open'
  | 'pending_approval'
  | 'accepted'
  | 'in_progress'
  | 'awaiting_completion'
  | 'completed'
  | 'cancelled';

export type PaymentMethod = 'stripe' | 'cash';

export type PaymentStatus = 'unpaid' | 'upfront_paid' | 'paid' | 'cash_deposited';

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
  onboarding_completed: boolean;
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
  phone: string | null;
  avatar_url: string | null;
  is_verified: boolean;
  is_available: boolean;
  bio: string;
  portfolio_urls: string[];
  created_at: string;
  updated_at: string;
  category?: ServiceCategory;
}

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
