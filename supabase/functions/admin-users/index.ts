// Supabase Edge Function: create or delete accounts from the Super Admin panel.
// The service role key lives only in the function's environment (Supabase secrets), never in the frontend.
// Deploy: supabase functions deploy admin-users --no-verify-jwt=false
// Secrets: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically to deployed functions.

import { createClient } from 'npm:@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

const ROLES = ['super_admin', 'admin', 'teacher', 'student']

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '')
  if (!token) return json({ error: 'Not logged in' }, 401)

  const url = Deno.env.get('SUPABASE_URL')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } })

  // Identify the caller from their own token, then confirm they are a Super Admin.
  const { data: userData, error: userErr } = await admin.auth.getUser(token)
  if (userErr || !userData.user) return json({ error: 'Session expired, please log in again' }, 401)

  const { data: caller } = await admin
    .from('profiles')
    .select('role, is_active')
    .eq('id', userData.user.id)
    .single()
  if (!caller || caller.role !== 'super_admin' || !caller.is_active) {
    return json({ error: 'Only the Super Admin can manage accounts' }, 403)
  }

  let body: any
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid request body' }, 400)
  }

  if (body.action === 'create') {
    const email = String(body.email ?? '').trim().toLowerCase()
    const password = String(body.password ?? '')
    const fullName = String(body.full_name ?? '').trim()
    const role = String(body.role ?? 'student')

    if (!email.includes('@')) return json({ error: 'Enter a valid email' }, 400)
    if (password.length < 8) return json({ error: 'Password must be at least 8 characters' }, 400)
    if (!ROLES.includes(role)) return json({ error: 'Unknown role' }, 400)

    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    })
    if (createErr || !created.user) return json({ error: createErr?.message ?? 'Could not create user' }, 400)

    // The signup trigger creates the profile row; set name and role afterwards.
    const { error: profErr } = await admin
      .from('profiles')
      .update({ full_name: fullName || null, role, is_active: true })
      .eq('id', created.user.id)
    if (profErr) return json({ error: profErr.message }, 400)

    return json({ ok: true, id: created.user.id })
  }

  if (body.action === 'delete') {
    const id = String(body.user_id ?? '')
    if (!id) return json({ error: 'Missing user' }, 400)
    if (id === userData.user.id) return json({ error: 'You cannot delete your own account' }, 400)

    const { data: target } = await admin.from('profiles').select('role').eq('id', id).maybeSingle()
    if (target?.role === 'super_admin') return json({ error: 'Super Admin accounts cannot be deleted' }, 403)

    const { error: delErr } = await admin.auth.admin.deleteUser(id)
    if (delErr) return json({ error: delErr.message }, 400)
    return json({ ok: true })
  }

  return json({ error: 'Unknown action' }, 400)
})
