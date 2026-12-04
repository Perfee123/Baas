begin;

create view public.worker_directory with (security_barrier = true) as
select w.id, w.full_name, w.category_id, w.hourly_rate_lkr, w.rating,
  w.completed_jobs, w.distance_km, w.location_area, w.avatar_url,
  w.is_verified, w.is_available, w.bio, w.portfolio_urls, w.created_at, w.updated_at,
  to_jsonb(c) as category
from public.workers w
join public.service_categories c on c.id = w.category_id
where w.is_verified and c.is_active;

create view public.worker_directory_reviews with (security_barrier = true) as
select r.id, r.worker_id, r.rating, r.comment, r.created_at
from public.reviews r
join public.worker_directory w on w.id = r.worker_id
join public.jobs j on j.id = r.job_id and j.customer_id = r.customer_id and j.worker_id = r.worker_id
where j.status = 'completed';

revoke all on public.worker_directory, public.worker_directory_reviews from public, anon, authenticated;
grant select on public.worker_directory, public.worker_directory_reviews to anon, authenticated;

commit;
