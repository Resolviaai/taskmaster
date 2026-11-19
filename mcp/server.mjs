#!/usr/bin/env node
/**
 * Taskmaster MCP (Model Context Protocol) Server
 * Stdio transport compatible with Claude Desktop, Antigravity, Cursor, and Gemini CLI.
 *
 * Requirements:
 *   Environment variable: TASKMASTER_API_KEY (e.g. tm_live_...)
 *   Optional: TASKMASTER_API_URL (defaults to production Supabase edge function)
 */

import readline from 'readline';

const API_BASE =
  process.env.TASKMASTER_API_URL ||
  'https://dffnfmtlbevwnqstlqmg.supabase.co/functions/v1/v1';

const API_KEY = process.env.TASKMASTER_API_KEY || '';

async function callTaskmasterApi(path, options = {}) {
  if (!API_KEY) {
    throw new Error(
      'TASKMASTER_API_KEY environment variable is missing. Generate one in Taskmaster Settings.',
    );
  }

  const url = `${API_BASE.replace(/\/$/, '')}${path}`;
  const headers = {
    Authorization: `Bearer ${API_KEY}`,
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  const res = await fetch(url, { ...options, headers });
  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.message || data.error || `HTTP ${res.status}`);
  }
  return data;
}

const TOOLS = [
  {
    name: 'taskmaster_status',
    description: 'Verify connection and check authenticated founder identity.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'taskmaster_list_tasks',
    description: 'List and filter tasks from the founder operations workspace.',
    inputSchema: {
      type: 'object',
      properties: {
        status: {
          type: 'string',
          enum: ['todo', 'in_progress', 'done'],
          description: 'Filter by status',
        },
        priority: {
          type: 'string',
          enum: ['P0', 'P1', 'P2', 'P3', 'P4'],
          description: 'Filter by priority level',
        },
        limit: {
          type: 'number',
          description: 'Max tasks to return (default 20)',
        },
      },
    },
  },
  {
    name: 'taskmaster_create_task',
    description: 'Create a new task in Taskmaster for Rohit or Aadarsh.',
    inputSchema: {
      type: 'object',
      required: ['title'],
      properties: {
        title: { type: 'string', description: 'Title of the task' },
        description: { type: 'string', description: 'Details or acceptance criteria' },
        priority: {
          type: 'string',
          enum: ['P0', 'P1', 'P2', 'P3', 'P4'],
          description: 'Priority (P0 = critical/urgent, P4 = backlog)',
        },
        due_date: {
          type: 'string',
          description: 'ISO-8601 deadline date or string (e.g. 2026-11-20T18:00:00Z)',
        },
      },
    },
  },
  {
    name: 'taskmaster_update_task',
    description: 'Update a task status or priority.',
    inputSchema: {
      type: 'object',
      required: ['taskId'],
      properties: {
        taskId: { type: 'string', description: 'The UUID of the task' },
        status: {
          type: 'string',
          enum: ['todo', 'in_progress', 'done'],
        },
        priority: {
          type: 'string',
          enum: ['P0', 'P1', 'P2', 'P3', 'P4'],
        },
      },
    },
  },
  {
    name: 'taskmaster_get_finance_summary',
    description: 'Get real-time business financial health: total revenue received, pending editor payables, active clients count.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'taskmaster_send_nudge',
    description: 'Send an instant push notification alert or nudge to the other co-founder.',
    inputSchema: {
      type: 'object',
      required: ['title', 'message'],
      properties: {
        title: { type: 'string', description: 'Notification title' },
        message: { type: 'string', description: 'Message body' },
      },
    },
  },
  {
    name: 'taskmaster_search_knowledge',
    description: 'Search company SOPs and knowledge base.',
    inputSchema: {
      type: 'object',
      required: ['query'],
      properties: {
        query: { type: 'string', description: 'Keyword query' },
      },
    },
  },
];

async function handleToolCall(name, args) {
  switch (name) {
    case 'taskmaster_status': {
      const res = await callTaskmasterApi('/status');
      return res;
    }
    case 'taskmaster_list_tasks': {
      const params = new URLSearchParams();
      if (args.status) params.set('status', args.status);
      if (args.priority) params.set('priority', args.priority);
      if (args.limit) params.set('limit', String(args.limit));
      const res = await callTaskmasterApi(`/tasks?${params.toString()}`);
      return res;
    }
    case 'taskmaster_create_task': {
      const res = await callTaskmasterApi('/tasks', {
        method: 'POST',
        body: JSON.stringify(args),
      });
      return res;
    }
    case 'taskmaster_update_task': {
      const { taskId, ...updates } = args;
      const res = await callTaskmasterApi(`/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      return res;
    }
    case 'taskmaster_get_finance_summary': {
      const res = await callTaskmasterApi('/finance/summary');
      return res;
    }
    case 'taskmaster_send_nudge': {
      const res = await callTaskmasterApi('/notifications/send', {
        method: 'POST',
        body: JSON.stringify(args),
      });
      return res;
    }
    case 'taskmaster_search_knowledge': {
      const res = await callTaskmasterApi(
        `/knowledge/search?q=${encodeURIComponent(args.query)}`,
      );
      return res;
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

// Stdio JSON-RPC 2.0 loop
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: false,
});

rl.on('line', async (line) => {
  if (!line.trim()) return;
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return;
  }

  const { id, method, params } = msg;

  if (method === 'initialize') {
    const response = {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: {
          name: 'taskmaster-mcp',
          version: '1.0.0',
        },
      },
    };
    process.stdout.write(JSON.stringify(response) + '\n');
    return;
  }

  if (method === 'notifications/initialized') {
    return;
  }

  if (method === 'tools/list') {
    const response = {
      jsonrpc: '2.0',
      id,
      result: { tools: TOOLS },
    };
    process.stdout.write(JSON.stringify(response) + '\n');
    return;
  }

  if (method === 'tools/call') {
    try {
      const result = await handleToolCall(params.name, params.arguments || {});
      const response = {
        jsonrpc: '2.0',
        id,
        result: {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2),
            },
          ],
        },
      };
      process.stdout.write(JSON.stringify(response) + '\n');
    } catch (err) {
      const response = {
        jsonrpc: '2.0',
        id,
        error: {
          code: -32603,
          message: err instanceof Error ? err.message : String(err),
        },
      };
      process.stdout.write(JSON.stringify(response) + '\n');
    }
    return;
  }

  if (id) {
    process.stdout.write(
      JSON.stringify({
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: 'Method not found' },
      }) + '\n',
    );
  }
});
