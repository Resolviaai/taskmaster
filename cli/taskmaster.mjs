#!/usr/bin/env node
/**
 * Taskmaster CLI (`taskmaster`)
 * Command-line tool for terminal agents (Codex, Claude Code, Antigravity, Gemini CLI)
 * and founders to interact with Taskmaster directly from the terminal.
 *
 * Usage:
 *   export TASKMASTER_API_KEY="tm_live_..."
 *   npx taskmaster status
 *   npx taskmaster tasks
 *   npx taskmaster task add "Complete thermodynamics formulas" --priority P1
 *   npx taskmaster task done <task_id>
 *   npx taskmaster finance
 *   npx taskmaster nudge "Hey, review the client proposal"
 */

const API_BASE =
  process.env.TASKMASTER_API_URL ||
  'https://dffnfmtlbevwnqstlqmg.supabase.co/functions/v1/v1';

const API_KEY = process.env.TASKMASTER_API_KEY || '';

async function request(path, options = {}) {
  if (!API_KEY) {
    console.error(
      '\x1b[31mError:\x1b[0m TASKMASTER_API_KEY environment variable is not set.\n' +
        'Please generate an API key in Taskmaster (Settings -> Developer & AI Integrations)\n' +
        'and set it in your environment: export TASKMASTER_API_KEY="tm_live_..."',
    );
    process.exit(1);
  }

  const url = `${API_BASE.replace(/\/$/, '')}${path}`;
  const headers = {
    Authorization: `Bearer ${API_KEY}`,
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  try {
    const res = await fetch(url, { ...options, headers });
    const data = await res.json();
    if (!res.ok) {
      console.error(`\x1b[31mAPI Error (${res.status}):\x1b[0m`, data.message || data.error);
      process.exit(1);
    }
    return data;
  } catch (err) {
    console.error('\x1b[31mNetwork Error:\x1b[0m', err.message);
    process.exit(1);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const command = args[0] || 'help';

  switch (command) {
    case 'status':
    case 'whoami': {
      const data = await request('/status');
      console.log('\n\x1b[32m✔ Taskmaster API Connected\x1b[0m');
      console.log(`Founder:  ${data.founder.email}`);
      console.log(`Key Name: ${data.key_name}`);
      console.log(`Scopes:   ${data.scopes.join(', ')}`);
      console.log(`Org ID:   ${data.organization_id}\n`);
      break;
    }

    case 'tasks':
    case 'task': {
      const sub = args[1];
      if (sub === 'add') {
        const title = args[2];
        if (!title) {
          console.error('\x1b[31mUsage:\x1b[0m taskmaster task add "<title>" [--priority P0-P4] [--desc "..."]');
          process.exit(1);
        }

        let priority = 'P2';
        let description = '';
        for (let i = 3; i < args.length; i++) {
          if (args[i] === '--priority' && args[i + 1]) priority = args[++i];
          if (args[i] === '--desc' && args[i + 1]) description = args[++i];
        }

        const res = await request('/tasks', {
          method: 'POST',
          body: JSON.stringify({ title, priority, description }),
        });
        console.log(`\n\x1b[32m✔ Task created:\x1b[0m [${res.task.priority}] ${res.task.title} (ID: ${res.task.id})\n`);
      } else if (sub === 'done') {
        const id = args[2];
        if (!id) {
          console.error('\x1b[31mUsage:\x1b[0m taskmaster task done <task_id>');
          process.exit(1);
        }
        const res = await request(`/tasks/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: 'done' }),
        });
        console.log(`\n\x1b[32m✔ Task marked done:\x1b[0m ${res.task.title}\n`);
      } else {
        // List tasks
        const res = await request('/tasks');
        console.log(`\n\x1b[1mTaskmaster Tasks (${res.count})\x1b[0m:`);
        if (!res.tasks || res.tasks.length === 0) {
          console.log('No pending tasks.\n');
          return;
        }
        res.tasks.forEach((t) => {
          const statusIcon = t.status === 'done' ? '\x1b[32m[DONE]\x1b[0m' : '\x1b[33m[TODO]\x1b[0m';
          const p = `\x1b[36m[${t.priority || 'P2'}]\x1b[0m`;
          console.log(`  ${statusIcon} ${p} ${t.title} \x1b[90m(${t.id.slice(0, 8)}…)\x1b[0m`);
        });
        console.log('');
      }
      break;
    }

    case 'finance': {
      const data = await request('/finance/summary');
      console.log('\n\x1b[1mFinancial Overview (Resolvia Operations)\x1b[0m:');
      console.log(`  Total Received (Completed Payments): ₹${Number(data.total_received).toLocaleString('en-IN')}`);
      console.log(`  Pending Editor Payables:             ₹${Number(data.pending_editor_payables).toLocaleString('en-IN')}`);
      console.log(`  Active Clients:                      ${data.active_clients}`);
      console.log(`  Active Editors:                      ${data.active_editors}\n`);
      break;
    }

    case 'nudge': {
      const msg = args.slice(1).join(' ');
      if (!msg) {
        console.error('\x1b[31mUsage:\x1b[0m taskmaster nudge "<message>"');
        process.exit(1);
      }
      await request('/notifications/send', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Co-Founder Terminal Nudge',
          message: msg,
        }),
      });
      console.log(`\n\x1b[32m✔ Nudge dispatched to co-founder.\x1b[0m\n`);
      break;
    }

    case 'search': {
      const q = args.slice(1).join(' ');
      if (!q) {
        console.error('\x1b[31mUsage:\x1b[0m taskmaster search "<query>"');
        process.exit(1);
      }
      const data = await request(`/knowledge/search?q=${encodeURIComponent(q)}`);
      console.log(`\n\x1b[1mKnowledge Results for "${q}"\x1b[0m:`);
      if (!data.results || data.results.length === 0) {
        console.log('No documents found.\n');
        return;
      }
      data.results.forEach((d) => {
        console.log(`  • ${d.title} (ID: ${d.id.slice(0, 8)}…)`);
      });
      console.log('');
      break;
    }

    default: {
      console.log(`
\x1b[1mTaskmaster CLI\x1b[0m — Official Terminal Agent & Founder CLI

Commands:
  \x1b[32mstatus\x1b[0m                Verify API key and view authenticated founder info
  \x1b[32mtasks\x1b[0m                 List active tasks
  \x1b[32mtask add "<title>"\x1b[0m    Create a new task (--priority P0-P4, --desc "...")
  \x1b[32mtask done <id>\x1b[0m        Mark task completed
  \x1b[32mfinance\x1b[0m               Show real-time business financial health
  \x1b[32mnudge "<msg>"\x1b[0m         Send real-time alert/nudge to co-founder
  \x1b[32msearch "<query>"\x1b[0m      Search company SOPs and knowledge base
`);
      break;
    }
  }
}

main().catch((err) => {
  console.error('\x1b[31mFatal error:\x1b[0m', err);
  process.exit(1);
});
