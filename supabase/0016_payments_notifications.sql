-- Manual payments with approval, discount coupons, and in-app notifications sent by staff.
-- Gateway integration (JazzCash, Easypaisa, cards) is added later; this works without any gateway.
-- Safe to run more than once.

-- 1) Coupons: percentage discounts with expiry and usage limits.
create table if not exists coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code = upper(code) and char_length(code) between 3 and 30),
  percent_off int not null check (percent_off between 1 and 100),
  active boolean not null default true,
  expires_at timestamptz,
  max_uses int check (max_uses is null or max_uses > 0),
  used_count int not null default 0,
  created_at timestamptz not null default now()
);

alter table coupons enable row level security;
drop policy if exists "staff manage coupons" on coupons;
create policy "staff manage coupons" on coupons for all to authenticated
  using (is_admin_or_above()) with check (is_admin_or_above());

-- 2) Payments: students submit proof; staff approve or reject. Only functions below change status.
create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  course_id uuid not null references courses(id) on delete cascade,
  amount numeric(12, 2) not null check (amount >= 0),
  currency text not null default 'PKR',
  method text not null,
  reference text,
  receipt_url text,
  coupon_code text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'refunded')),
  note text,
  created_at timestamptz not null default now(),
  reviewed_by uuid references profiles(id) on delete set null,
  reviewed_at timestamptz
);

alter table payments enable row level security;
drop policy if exists "own or staff read payments" on payments;
create policy "own or staff read payments" on payments for select to authenticated
  using (user_id = auth.uid() or is_admin_or_above());

-- Price after coupon, computed on the server so the browser cannot change it.
drop function if exists create_payment(uuid, text, text, text);

create or replace function create_payment(p_course_id uuid, p_method text, p_reference text, p_coupon text, p_receipt text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_price numeric;
  v_coupon coupons%rowtype;
  v_amount numeric;
  v_status text := 'pending';
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'Please log in first'; end if;
  if p_method is null or char_length(trim(p_method)) = 0 then raise exception 'Choose a payment method'; end if;

  select price into v_price from courses where id = p_course_id and is_published;
  if not found then raise exception 'This course is not available'; end if;

  if exists (select 1 from course_enrollments where course_id = p_course_id and student_id = auth.uid()) then
    raise exception 'You are already enrolled in this course';
  end if;
  if exists (select 1 from payments where course_id = p_course_id and user_id = auth.uid() and status = 'pending') then
    raise exception 'You already have a payment waiting for review for this course';
  end if;

  v_amount := coalesce(v_price, 0);
  if p_coupon is not null and trim(p_coupon) <> '' then
    select * into v_coupon from coupons
      where code = upper(trim(p_coupon)) and active
        and (expires_at is null or expires_at > now())
        and (max_uses is null or used_count < max_uses);
    if not found then raise exception 'This coupon is not valid or has expired'; end if;
    v_amount := round(v_amount * (1 - v_coupon.percent_off / 100.0), 2);
  end if;

  -- Paid courses need a receipt; staff approve the payment after checking it.
  if v_amount > 0 and (p_receipt is null or trim(p_receipt) = '') then
    raise exception 'Upload your payment receipt first';
  end if;

  -- Free courses (or fully discounted ones) are enrolled straight away.
  if v_amount = 0 then
    v_status := 'approved';
    insert into course_enrollments (course_id, student_id) values (p_course_id, auth.uid()) on conflict do nothing;
  end if;

  insert into payments (user_id, course_id, amount, method, reference, receipt_url, coupon_code, status, reviewed_at)
  values (auth.uid(), p_course_id, v_amount, trim(p_method), nullif(trim(coalesce(p_reference, '')), ''),
          nullif(trim(coalesce(p_receipt, '')), ''),
          case when v_coupon.id is not null then v_coupon.code end, v_status,
          case when v_status = 'approved' then now() end)
  returning id into v_id;

  if v_status = 'approved' and v_coupon.id is not null then
    update coupons set used_count = used_count + 1 where id = v_coupon.id;
  end if;

  return v_id;
end $$;

grant execute on function create_payment(uuid, text, text, text, text) to authenticated;

create or replace function approve_payment(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_pay payments%rowtype;
begin
  if not is_admin_or_above() then raise exception 'Only admins can approve payments'; end if;
  select * into v_pay from payments where id = p_id;
  if not found then raise exception 'Payment not found'; end if;
  if v_pay.status <> 'pending' then raise exception 'Only pending payments can be approved'; end if;

  update payments set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now() where id = p_id;
  insert into course_enrollments (course_id, student_id) values (v_pay.course_id, v_pay.user_id) on conflict do nothing;
  if v_pay.coupon_code is not null then
    update coupons set used_count = used_count + 1 where code = v_pay.coupon_code;
  end if;
  insert into notifications (user_id, title, body, link)
  values (v_pay.user_id, 'Payment approved', 'Your payment was approved. You are now enrolled.', '/courses/' || v_pay.course_id);
end $$;

create or replace function reject_payment(p_id uuid, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare v_pay payments%rowtype;
begin
  if not is_admin_or_above() then raise exception 'Only admins can reject payments'; end if;
  select * into v_pay from payments where id = p_id;
  if not found then raise exception 'Payment not found'; end if;
  if v_pay.status <> 'pending' then raise exception 'Only pending payments can be rejected'; end if;

  update payments set status = 'rejected', note = p_note, reviewed_by = auth.uid(), reviewed_at = now() where id = p_id;
  insert into notifications (user_id, title, body)
  values (v_pay.user_id, 'Payment not approved', coalesce(p_note, 'Please contact the academy for details.'));
end $$;

-- Refund: the payment is marked refunded and the student loses access to the course.
create or replace function refund_payment(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_pay payments%rowtype;
begin
  if not is_super_admin() then raise exception 'Only the Super Admin can refund payments'; end if;
  select * into v_pay from payments where id = p_id;
  if not found then raise exception 'Payment not found'; end if;
  if v_pay.status <> 'approved' then raise exception 'Only approved payments can be refunded'; end if;

  update payments set status = 'refunded', reviewed_by = auth.uid(), reviewed_at = now() where id = p_id;
  delete from course_enrollments where course_id = v_pay.course_id and student_id = v_pay.user_id;
end $$;

grant execute on function approve_payment(uuid) to authenticated;
grant execute on function reject_payment(uuid, text) to authenticated;
grant execute on function refund_payment(uuid) to authenticated;

drop trigger if exists audit_payments on payments;
create trigger audit_payments after update on payments for each row
  when (old.status is distinct from new.status)
  execute function audit_change();

-- 3) Notifications: students read and mark their own; staff send to an audience.
alter table notifications enable row level security;
drop policy if exists "own notifications" on notifications;
create policy "own notifications" on notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists "mark own notifications read" on notifications;
create policy "mark own notifications read" on notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- p_audience: 'all' (everyone), 'students', 'staff', or 'course' (students enrolled in p_course_id).
create or replace function send_notification(p_title text, p_body text, p_link text, p_audience text, p_course_id uuid)
returns int language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  if not is_admin_or_above() then raise exception 'Only admins can send notifications'; end if;
  if p_audience not in ('all', 'students', 'staff', 'course') then raise exception 'Unknown audience'; end if;
  if p_audience = 'course' and p_course_id is null then raise exception 'Choose a course'; end if;

  insert into notifications (user_id, title, body, link)
  select p.id, p_title, p_body, p_link
  from profiles p
  where p.is_active
    and (
      p_audience = 'all'
      or (p_audience = 'students' and p.role = 'student')
      or (p_audience = 'staff' and p.role in ('super_admin', 'admin', 'teacher'))
      or (p_audience = 'course' and p.role = 'student'
          and exists (select 1 from course_enrollments e where e.course_id = p_course_id and e.student_id = p.id))
    );
  get diagnostics v_count = row_count;
  return v_count;
end $$;

grant execute on function send_notification(text, text, text, text, uuid) to authenticated;

-- 4) Super Admin accounts are protected in the database too, not only in the UI.
create or replace function protect_super_admins()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.role = 'super_admin' and auth.uid() is not null
     and (new.role <> 'super_admin' or new.is_active = false) then
    raise exception 'Super Admin accounts cannot be changed or disabled';
  end if;
  return new;
end $$;

drop trigger if exists protect_super_admins on profiles;
create trigger protect_super_admins before update on profiles
  for each row execute function protect_super_admins();
