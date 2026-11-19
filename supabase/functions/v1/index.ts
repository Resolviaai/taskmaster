// ============================================================================
// Supabase Edge Function: v1
// Unified External REST API & AI Integration Gateway
//
// Powered by Cryptographic Founder API Keys (tm_live_...)
// Endpoints:
//   - GET   /v1/status
//   - GET   /v1/tasks
//   - POST  /v1/tasks
//   - PATCH /v1/tasks/:id
//   - GET   /v1/finance/summary
//   - POST  /v1/notifications/send
//   - GET   /v1/knowledge/search
//
// Invariants:
//   1) Zero DELETE endpoints anywhere in the API.
//   2) Authenticates via SHA-256 hash lookup in public.api_keys.
//   3) Enforces two-founder allowlist check via private.founder_allowlist.
// ============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.0';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

async function sha256Hex(message: string): Promise<string> {
  const msgUint8 = new TextEncoder().encode(message.trim());
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

interface AuthContext {
  key_id: string;
  user_id: string;
  organization_id: string;
  user_email: string;
  key_name: string;
  scopes: string[];
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

  if (!supabaseUrl || !serviceRoleKey) {
    return json({ error: 'Server configuration error' }, 500);
  }

  // Extract Bearer token or apiKey query param
  const url = new URL(req.url);
  const authHeader = req.headers.get('Authorization') || '';
  let token = '';

  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (url.searchParams.has('apiKey')) {
    token = url.searchParams.get('apiKey') || '';
  }

  if (!token || !token.startsWith('tm_live_')) {
    return json(
      {
        error: 'Unauthorized',
        message: 'Missing or malformed Taskmaster API key. Format must be: Bearer tm_live_...',
      },
      401,
    );
  }

  // Create admin client to verify the cryptographic key hash
  const adminClient = createClient(supabaseUrl, serviceRoleKey);
  const keyHash = await sha256Hex(token);

  const { data: authRows, error: authErr } = await adminClient.rpc('verify_founder_api_key', {
    p_key_hash: keyHash,
  });

  if (authErr || !authRows || authRows.length === 0) {
    return json(
      {
        error: 'Unauthorized',
        message: 'Invalid, expired, or revoked API key, or non-founder identity.',
      },
      401,
    );
  }

  const authCtx: AuthContext = authRows[0];
  const { pathname } = url;
  const pathParts = pathname.replace(/^\/v1\/?/, '').split('/').filter(Boolean);
  const resource = pathParts[0] || 'status';
  const subId = pathParts[1];

  // 1. Status / WhoAmI Endpoint
  if (resource === 'status' && req.method === 'GET') {
    return json({
      status: 'ok',
      version: '1.0.0',
      founder: {
        email: authCtx.user_email,
        id: authCtx.user_id,
      },
      organization_id: authCtx.organization_id,
      key_name: authCtx.key_name,
      scopes: authCtx.scopes,
      timestamp: new Date().toISOString(),
    });
  }

  // 2. Tasks Endpoints
  if (resource === 'tasks') {
    // GET /v1/tasks
    if (req.method === 'GET') {
      const priority = url.searchParams.get('priority');
      const status = url.searchParams.get('status');
      const limit = Math.min(Number(url.searchParams.get('limit') || '30'), 100);

      let query = adminClient
        .from('tasks')
        .select('*')
        .eq('organization_id', authCtx.organization_id)
        .is('deleted_at', null)
        .order('priority_score', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(limit);

      if (priority) query = query.eq('priority', priority);
      if (status) query = query.eq('status', status);

      const { data, error } = await query;
      if (error) return json({ error: error.message }, 500);
      return json({ tasks: data, count: data?.length || 0 });
    }

    // POST /v1/tasks
    if (req.method === 'POST') {
      if (!authCtx.scopes.includes('write')) {
        return json({ error: 'Forbidden: API key does not possess write scope' }, 403);
      }

      let payload: Record<string, unknown> = {};
      try {
        payload = await req.json();
      } catch {
        return json({ error: 'Invalid JSON body' }, 400);
      }

      const title = String(payload.title || '').trim();
      if (!title) {
        return json({ error: 'Task title is required' }, 400);
      }

      const { data, error } = await adminClient
        .from('tasks')
        .insert({
          organization_id: authCtx.organization_id,
          created_by: authCtx.user_id,
          title,
          description: payload.description ? String(payload.description) : null,
          priority: payload.priority ? String(payload.priority) : 'P2',
          status: payload.status ? String(payload.status) : 'todo',
          due_date: payload.due_date ? String(payload.due_date) : null,
          assigned_to: payload.assigned_to ? String(payload.assigned_to) : authCtx.user_id,
        })
        .select('*')
        .single();

      if (error) return json({ error: error.message }, 500);
      return json({ task: data, message: 'Task created successfully' }, 201);
    }

    // PATCH /v1/tasks/:id
    if (req.method === 'PATCH' && subId) {
      if (!authCtx.scopes.includes('write')) {
        return json({ error: 'Forbidden: API key does not possess write scope' }, 403);
      }

      let payload: Record<string, unknown> = {};
      try {
        payload = await req.json();
      } catch {
        return json({ error: 'Invalid JSON body' }, 400);
      }

      const updates: Record<string, unknown> = {};
      if (payload.status !== undefined) updates.status = payload.status;
      if (payload.priority !== undefined) updates.priority = payload.priority;
      if (payload.title !== undefined) updates.title = payload.title;
      if (payload.description !== undefined) updates.description = payload.description;
      if (payload.due_date !== undefined) updates.due_date = payload.due_date;

      const { data, error } = await adminClient
        .from('tasks')
        .update(updates)
        .eq('id', subId)
        .eq('organization_id', authCtx.organization_id)
        .select('*')
        .single();

      if (error) return json({ error: error.message }, 500);
      return json({ task: data, message: 'Task updated successfully' });
    }
  }

  // 3. Finance Summary Endpoint (Read Only)
  if (resource === 'finance' && subId === 'summary' && req.method === 'GET') {
    // Aggregate financial status safely
    const [clientsRes, editorsRes, paymentsRes] = await Promise.all([
      adminClient
        .from('clients')
        .select('id, name, total_billed, total_paid')
        .eq('organization_id', authCtx.organization_id),
      adminClient
        .from('editors')
        .select('id, name, balance_owed')
        .eq('organization_id', authCtx.organization_id),
      adminClient
        .from('client_payments')
        .select('amount, status, payment_date')
        .eq('organization_id', authCtx.organization_id),
    ]);

    const totalPaid = (paymentsRes.data || [])
      .filter((p) => p.status === 'completed')
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);

    const pendingEditorPayables = (editorsRes.data || []).reduce(
      (sum, e) => sum + Number(e.balance_owed || 0),
      0,
    );

    return json({
      currency: 'INR',
      total_received: totalPaid,
      pending_editor_payables: pendingEditorPayables,
      active_clients: clientsRes.data?.length || 0,
      active_editors: editorsRes.data?.length || 0,
      timestamp: new Date().toISOString(),
    });
  }

  // 4. Notifications / Nudge Endpoint
  if (resource === 'notifications' && subId === 'send' && req.method === 'POST') {
    if (!authCtx.scopes.includes('write')) {
      return json({ error: 'Forbidden: API key does not possess write scope' }, 403);
    }

    let payload: Record<string, unknown> = {};
    try {
      payload = await req.json();
    } catch {
      return json({ error: 'Invalid JSON body' }, 400);
    }

    const title = String(payload.title || '').trim();
    const message = String(payload.message || '').trim();

    if (!title || !message) {
      return json({ error: 'Both title and message are required' }, 400);
    }

    // Find the other founder automatically
    const { data: members } = await adminClient
      .from('org_members')
      .select('user_id')
      .eq('organization_id', authCtx.organization_id)
      .eq('status', 'active');

    const coFounderId = members?.find((m) => m.user_id !== authCtx.user_id)?.user_id || authCtx.user_id;

    const { error: notifErr } = await adminClient.from('notifications').insert({
      organization_id: authCtx.organization_id,
      recipient_user_id: coFounderId,
      actor_user_id: authCtx.user_id,
      category: 'general',
      title,
      body: message,
      link: payload.link ? String(payload.link) : null,
      priority: payload.priority ? String(payload.priority) : 'normal',
    });

    if (notifErr) return json({ error: notifErr.message }, 500);
    return json({ success: true, message: 'Notification dispatched to co-founder' }, 201);
  }

  // 5. Knowledge Search Endpoint
  if (resource === 'knowledge' && subId === 'search' && req.method === 'GET') {
    const q = url.searchParams.get('q') || '';
    if (!q.trim()) {
      return json({ results: [] });
    }

    const { data, error } = await adminClient
      .from('knowledge_documents')
      .select('id, title, content, tags, updated_at')
      .eq('organization_id', authCtx.organization_id)
      .ilike('title', `%${q}%`)
      .limit(10);

    if (error) return json({ error: error.message }, 500);
    return json({ query: q, results: data || [] });
  }

  return json({ error: 'Not found', path: pathname }, 404);
});
