// Supabase Edge Function: ai-assistant
// Deploy with:
//   supabase secrets set GEMINI_API_KEY=<your-key>
//   supabase functions deploy ai-assistant
//
// Security invariants:
// - Verifies caller's Supabase JWT via `supabase.auth.getUser()`
// - Verifies caller is an active member of `organizationId`
// - Uses `GEMINI_API_KEY` strictly server-side (never exposed in browser code)
// - Strictly read-only synthesis & priority reasoning — never writes/deletes DB rows

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.0';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const GEMINI_MODEL = Deno.env.get('GEMINI_MODEL') || 'gemini-2.5-flash';

interface ChatRequestBody {
  mode?: 'chat' | 'prioritize';
  organizationId?: string;
  prompt?: string;
  contextMarkdown?: string;
  memories?: string[];
  taskContext?: Record<string, unknown>;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const geminiKey = Deno.env.get('GEMINI_API_KEY');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');

  if (!geminiKey || !supabaseUrl || !supabaseAnonKey) {
    return jsonResponse({ error: 'AI service not configured on server' }, 503);
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return jsonResponse({ error: 'Missing Authorization header' }, 401);
  }

  let body: ChatRequestBody;
  try {
    body = (await req.json()) as ChatRequestBody;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const organizationId = typeof body.organizationId === 'string' ? body.organizationId.trim() : '';
  if (!organizationId) {
    return jsonResponse({ error: 'organizationId is required' }, 400);
  }

  // Verify caller JWT and active org membership under the user's own RLS context
  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  const { data: membership, error: memberError } = await supabase
    .from('organization_members')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('user_id', user.id)
    .eq('status', 'active')
    .maybeSingle();

  if (memberError || !membership) {
    return jsonResponse({ error: 'Forbidden: active organization membership required' }, 403);
  }

  const mode = body.mode === 'prioritize' ? 'prioritize' : 'chat';

  const systemInstruction =
    mode === 'prioritize'
      ? [
          'You are the Taskmaster AI Prioritization advisor for two company founders (Rohit and Adarsh).',
          'Evaluate the provided task context and deterministic score using P0 (Immediate), P1 (Urgent), P2 (Normal), P3 (Low), P4 (Someday).',
          'Keep your response concise (2–4 sentences): explain WHY the task has that priority, highlight deadline/client risk, and ask 1 short clarifying question only if key context is missing.',
          'Never claim to modify, reassign, or complete the task automatically — founders decide.',
        ].join(' ')
      : [
          'You are the Taskmaster Operational Copilot for two company founders (Rohit Bag and Adarsh Singh Chauhan).',
          'Answer strictly using the live read-only workspace snapshot and approved memories provided below.',
          'Rules:',
          '1) Be concise, actionable, and executive-ready (clean Markdown headings & bullet points, zero fluff, zero decorative emojis).',
          '2) Never invent numbers, dates, clients, or tasks not present in the snapshot.',
          '3) Never conflate revenue/income received, expenses paid, profit, cash balance, receivables, or editor payables.',
          '4) Never claim to execute destructive database actions or write changes directly — if a task draft is included, tell the founder to review and click Confirm & Create Task.',
          '5) Never output raw secrets or restricted vault contents.',
        ].join('\n');

  const memoriesBlock =
    Array.isArray(body.memories) && body.memories.length > 0
      ? `\n\nApproved workspace memory:\n${body.memories.slice(0, 10).map((m) => `- ${String(m)}`).join('\n')}`
      : '';

  const userContent =
    mode === 'prioritize'
      ? `Task evaluation payload:\n${JSON.stringify(body.taskContext ?? {}, null, 2)}`
      : `Founder question: ${(body.prompt ?? '').slice(0, 2000)}\n\nLive workspace snapshot (read-only RLS data):\n${(body.contextMarkdown ?? '').slice(0, 16000)}${memoriesBlock}`;

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(geminiKey)}`;

    const geminiRes = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: 'user', parts: [{ text: userContent }] }],
        generationConfig: {
          temperature: 0.25,
          maxOutputTokens: mode === 'prioritize' ? 280 : 900,
        },
      }),
    });

    if (!geminiRes.ok) {
      return jsonResponse({ error: `Upstream Gemini error (${geminiRes.status})` }, 502);
    }

    const geminiJson = (await geminiRes.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };

    const reply =
      geminiJson.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join('')
        .trim() ?? '';

    if (!reply) {
      return jsonResponse({ error: 'Empty response from Gemini' }, 502);
    }

    return jsonResponse({
      reply,
      model: GEMINI_MODEL,
      provider: 'gemini-edge',
      inputTokens: geminiJson.usageMetadata?.promptTokenCount ?? 0,
      outputTokens: geminiJson.usageMetadata?.candidatesTokenCount ?? 0,
    });
  } catch {
    return jsonResponse({ error: 'Failed to reach Gemini API' }, 502);
  }
});
