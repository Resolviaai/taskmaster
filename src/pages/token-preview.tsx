import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  ChevronRight,
  Folder,
  Home,
  IndianRupee,
  Inbox,
  ListTodo,
  MoreHorizontal,
  Moon,
  Plus,
  Search,
  Sun,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { IconTile } from '@/components/ui/icon-tile';
import { Input } from '@/components/ui/input';

/**
 * Token-verification page — visual check of every token in DESIGN-SYSTEM.md
 * (§2 palette, §3 typography, §5 radius, §6 shadows, §7 components, §9 nav)
 * in light AND dark (§11: both themes verified together).
 * Temporary scaffold page; replaced by real screens after the auth shell.
 */

/* ---------------------------------- theme --------------------------------- */

function useDarkMode(): [boolean, () => void] {
  const [dark, setDark] = useState<boolean>(() =>
    document.documentElement.classList.contains('dark'),
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem('theme', dark ? 'dark' : 'light');
    } catch {
      // storage unavailable (private mode) — theme simply won't persist
    }
  }, [dark]);

  return [dark, () => setDark((d) => !d)];
}

/* --------------------------------- layout --------------------------------- */

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-h2">{title}</h2>
      {children}
    </section>
  );
}

type Swatch = { label: string; hex: string; note?: string };

// Static brand scale — identical HEX in both themes (inline style, exact value)
const brandScale: Swatch[] = [
  { label: 'green-50', hex: '#F0F7EE' },
  { label: 'green-100', hex: '#E2F0DF' },
  { label: 'green-200', hex: '#C9E4C5' },
  { label: 'green-300', hex: '#A5D1A0' },
  { label: 'green-400', hex: '#78BD7E' },
  { label: 'green-500', hex: '#4CA964' },
  { label: 'green-600', hex: '#338A4D' },
  { label: 'green-700', hex: '#27693D' },
  { label: 'green-800', hex: '#1F5535' },
  { label: 'green-900', hex: '#1D3B2A', note: 'brand anchor' },
  { label: 'green-950', hex: '#142A1E' },
  { label: 'lime-300', hex: '#C9E97E', note: 'FAB' },
  { label: 'red-100 / red-600', hex: '#D64545', note: 'tint + solid' },
  { label: 'amber-100 / amber-600', hex: '#C08A2D', note: 'tint + solid' },
  { label: 'teal-100 / teal-600', hex: '#2E8F87', note: 'tint + solid' },
  { label: 'sage', hex: '#7EA878', note: '#A9C5A0 → #7EA878' },
];

// Theme-adaptive tokens — rendered with real classes so both modes show
const semanticSwatches: Array<{ label: string; className: string }> = [
  { label: 'background', className: 'bg-background' },
  { label: 'surface / card', className: 'bg-card' },
  { label: 'surface-muted', className: 'bg-secondary' },
  { label: 'accent (green tint)', className: 'bg-accent' },
  { label: 'primary button', className: 'bg-primary' },
  { label: 'text-primary', className: 'bg-foreground' },
  { label: 'text-secondary', className: 'bg-muted-foreground' },
  { label: 'text-muted', className: 'bg-faint' },
  { label: 'text-disabled', className: 'bg-disabled' },
  { label: 'destructive', className: 'bg-destructive' },
  { label: 'focus ring (green-400)', className: 'bg-ring' },
  { label: 'border hairline', className: 'bg-border' },
];

const typeRoles: Array<{ role: string; spec: string; sample: ReactNode }> = [
  { role: 'display', spec: '28/34 · 800', sample: <span className="text-display">Good morning, Rohit</span> },
  { role: 'h1 — page title', spec: '24/30 · 700', sample: <span className="text-h1">Finance</span> },
  {
    role: 'hero money',
    spec: '32–36/1.15 · 800 · tabular',
    sample: <span className="text-hero tabular-nums">₹41,600</span>,
  },
  {
    role: 'h2 — section header',
    spec: '17/24 · 700 + muted 500 count',
    sample: (
      <span className="text-h2">
        Today <span className="text-body font-medium text-faint">(8)</span>
      </span>
    ),
  },
  { role: 'stat tile', spec: '18/24 · 700 · tabular', sample: <span className="text-stat tabular-nums">18</span> },
  { role: 'body', spec: '15/22 · 500', sample: <span className="text-body">Design tokens applied across the hub.</span> },
  { role: 'meta / secondary', spec: '13/18 · 400', sample: <span className="text-meta text-muted-foreground">Due today · 4:00 PM</span> },
  { role: 'caption / pill', spec: '12/16 · 600', sample: <span className="text-caption">VIEW ALL</span> },
];

/* ---------------------------------- page ---------------------------------- */

export function TokenPreview() {
  const [dark, toggleDark] = useDarkMode();

  return (
    <div className="min-h-screen bg-background">
      {/* Topbar */}
      <header className="sticky top-0 z-10 flex items-center justify-between bg-background/80 px-5 py-3 backdrop-blur md:px-8">
        <div>
          <h1 className="text-h1">Design tokens</h1>
          <p className="text-meta text-faint">DESIGN-SYSTEM.md · v1.0 · light + dark verified</p>
        </div>
        <Button variant="secondary" size="sm" onClick={toggleDark}>
          {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          {dark ? 'Light' : 'Dark'}
        </Button>
      </header>

      <main className="mx-auto max-w-3xl space-y-8 px-5 pb-24 md:px-8">
        {/* 1 · Palette */}
        <Section title="1 · Palette">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
            {semanticSwatches.map((s) => (
              <div key={s.label} className="rounded-md bg-card p-2.5 shadow-card">
                <div className={`h-10 rounded-xs ${s.className}`} />
                <p className="mt-2 text-caption">{s.label}</p>
                <p className="text-meta text-faint">theme-adaptive</p>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
            {brandScale.map((s) => (
              <div key={s.label} className="rounded-md bg-card p-2.5 shadow-card">
                <div className="h-10 rounded-xs" style={{ backgroundColor: s.hex }} />
                <p className="mt-2 text-caption">{s.label}</p>
                <p className="text-meta text-faint">
                  {s.hex}
                  {s.note ? ` · ${s.note}` : ''}
                </p>
              </div>
            ))}
          </div>
        </Section>

        {/* 2 · Typography */}
        <Section title="2 · Typography — Inter, self-hosted">
          <Card className="divide-y divide-border p-0 md:p-0">
            {typeRoles.map((t) => (
              <div key={t.role} className="flex items-baseline justify-between gap-4 p-4 first:rounded-t-md last:rounded-b-md">
                <div className="min-w-[130px] shrink-0">
                  <p className="text-caption">{t.role}</p>
                  <p className="text-meta text-faint">{t.spec}</p>
                </div>
                <div className="text-right">{t.sample}</div>
              </div>
            ))}
          </Card>
        </Section>

        {/* 3 · Buttons */}
        <Section title="3 · Buttons — pill · press 0.97 · h-44/48">
          <Card className="flex flex-wrap items-center gap-3">
            <Button>Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="tinted">View all</Button>
            <Button variant="destructive">Destructive</Button>
            <Button variant="ghost">Ghost</Button>
            <Button disabled>Disabled</Button>
            <Button variant="secondary" size="iconLg" className="shadow-float">
              <Bell className="h-5 w-5" />
            </Button>
            <Button variant="ghost" size="icon" className="bg-secondary">
              <Search className="h-5 w-5" />
            </Button>
            <Button variant="fab" size="icon">
              <Plus className="h-6 w-6" />
            </Button>
            <Button size="sm">Small</Button>
            <Button size="lg">Large</Button>
          </Card>
        </Section>

        {/* 4 · Pills & chips */}
        <Section title="4 · Status pills, priority pills, filter chips">
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="success">Active</Badge>
              <Badge variant="completed">Completed</Badge>
              <Badge variant="warn">Pipeline</Badge>
              <Badge variant="muted">Paused</Badge>
              <Badge variant="danger">Lost</Badge>
              <Badge variant="info">Planning</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="completed">Low</Badge>
              <Badge variant="warn">Medium</Badge>
              <Badge variant="danger">High</Badge>
              <Badge variant="solid">Urgent</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-9 items-center rounded-full bg-accent px-4 text-caption text-accent-foreground">
                All (12)
              </span>
              <span className="inline-flex h-9 items-center rounded-full bg-secondary px-4 text-caption text-muted-foreground">
                Open (4)
              </span>
              <span className="inline-flex h-9 items-center rounded-full bg-secondary px-4 text-caption text-muted-foreground">
                Done (8)
              </span>
            </div>
          </Card>
        </Section>

        {/* 5 · Cards, tiles, money, hero, banner, progress */}
        <Section title="5 · Cards · icon tiles · signed money · hero · progress">
          <div className="grid gap-3 md:grid-cols-3">
            <Card className="flex items-center gap-3">
              <IconTile tint="teal" size="md">
                <Users className="h-5 w-5" />
              </IconTile>
              <div>
                <p className="text-stat tabular-nums">18</p>
                <p className="text-meta text-faint">Active clients</p>
              </div>
            </Card>

            <Card className="flex items-center gap-3">
              <IconTile tint="green" size="md">
                <ArrowUpRight className="h-5 w-5" />
              </IconTile>
              <div className="min-w-0 flex-1">
                <p className="truncate text-body font-semibold">Invoice #INV-0042</p>
                <p className="text-meta text-faint">Received today</p>
              </div>
              <p className="text-body font-bold tabular-nums text-green-700 dark:text-green-300">+ ₹12,200</p>
            </Card>

            <Card className="flex items-center gap-3">
              <IconTile tint="red" size="md">
                <ArrowDownLeft className="h-5 w-5" aria-hidden="true" />
              </IconTile>
              <div className="min-w-0 flex-1">
                <p className="truncate text-body font-semibold">Rent — November</p>
                <p className="text-meta text-faint">Paid 2 days ago</p>
              </div>
              <p className="text-body font-bold tabular-nums text-pill-danger-text">− ₹15,000</p>
            </Card>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {/* Hero — green-900 anchor, radius-lg, on-brand-muted labels */}
            <div className="rounded-lg bg-green-900 p-5 text-white ring-1 ring-white/10">
              <span className="inline-flex h-8 items-center rounded-full bg-white/10 px-3 text-caption">
                This month
              </span>
              <p className="mt-4 text-caption font-medium text-white/70">Total income</p>
              <p className="text-hero tabular-nums">₹41,600</p>
              <p className="text-caption text-green-300">+12.4% vs last month</p>
            </div>

            {/* Banner — sage gradient, circular light trailing button */}
            <div className="sage-banner flex items-center justify-between rounded-lg p-5 text-white">
              <div>
                <p className="text-caption font-medium opacity-90">Today's focus</p>
                <p className="text-h2">3 tasks need attention</p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="bg-white/20 text-white hover:bg-white/30"
              >
                <ChevronRight className="h-5 w-5" />
              </Button>
            </div>
          </div>

          <Card className="space-y-2">
            <div className="flex items-baseline justify-between">
              <p className="text-body font-semibold">Video edits</p>
              <p className="text-meta text-faint">8 / 12 videos</p>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
              <div className="progress-fill h-full rounded-full" style={{ width: '67%' }} />
            </div>
            <p className="text-right text-caption text-green-700 dark:text-green-300">67%</p>
          </Card>
        </Section>

        {/* 6 · Inputs */}
        <Section title="6 · Inputs — radius-sm · focus ring green-400/500">
          <Card className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="demo-title" className="text-[13px] font-semibold">
                Task title
              </label>
              <Input id="demo-title" placeholder="Design the invoice flow" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="demo-search" className="text-[13px] font-semibold">
                Search (pill)
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
                <Input id="demo-search" className="h-10 rounded-full pl-10" placeholder="Search anything…" />
              </div>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="demo-error" className="text-[13px] font-semibold">
                Error state
              </label>
              <Input id="demo-error" defaultValue="₹-50" className="border-destructive" />
              <p className="text-caption text-pill-danger-text">Enter a positive amount</p>
            </div>
          </Card>
        </Section>

        {/* 7 · Navigation + FAB */}
        <Section title="7 · Navigation — sidebar pill · mobile squircle · FAB">
          <div className="grid gap-3 md:grid-cols-2">
            <Card className="space-y-1 p-2 md:p-2">
              <p className="inline-flex h-10 w-full items-center gap-3 rounded-full bg-primary px-4 text-body font-semibold text-primary-foreground shadow-brand">
                <Home className="h-5 w-5" /> Dashboard
              </p>
              {[
                { icon: ListTodo, label: 'Tasks' },
                { icon: Users, label: 'Clients' },
                { icon: IndianRupee, label: 'Finance' },
              ].map((item) => (
                <p
                  key={item.label}
                  className="inline-flex h-10 w-full items-center gap-3 rounded-full px-4 text-body text-muted-foreground hover:bg-secondary"
                >
                  <item.icon className="h-5 w-5" /> {item.label}
                </p>
              ))}
              <p className="inline-flex h-10 w-full items-center gap-3 rounded-full px-4 text-body text-muted-foreground hover:bg-secondary">
                <MoreHorizontal className="h-5 w-5" /> More
              </p>
            </Card>

            <div className="space-y-3">
              <Card className="p-0 md:p-0">
                <div className="flex items-center justify-around px-4 py-3 pb-safe">
                  <span className="flex h-9 w-14 items-center justify-center rounded-md bg-primary text-primary-foreground shadow-brand">
                    <Home className="h-5 w-5" />
                  </span>
                  <ListTodo className="h-6 w-6 text-foreground" />
                  <Users className="h-6 w-6 text-foreground" />
                  <IndianRupee className="h-6 w-6 text-foreground" />
                  <MoreHorizontal className="h-6 w-6 text-foreground" />
                </div>
              </Card>
              <Card className="flex items-center gap-4">
                <Button variant="fab" size="icon">
                  <Plus className="h-6 w-6" />
                </Button>
                <p className="text-meta text-muted-foreground">
                  FAB — 56 · lime-300 · green-900 glyph · shadow-float
                </p>
              </Card>
            </div>
          </div>
        </Section>

        {/* 8 · Icon tile set */}
        <Section title="8 · Tinted icon tiles (36/40 · radius-sm)">
          <Card className="flex flex-wrap items-center gap-3">
            <IconTile tint="green" size="md">
              <CheckCircle2 className="h-5 w-5" />
            </IconTile>
            <IconTile tint="amber" size="md">
              <Folder className="h-5 w-5" />
            </IconTile>
            <IconTile tint="teal" size="md">
              <Users className="h-5 w-5" />
            </IconTile>
            <IconTile tint="red" size="md">
              <ArrowDownLeft className="h-5 w-5" />
            </IconTile>
            <IconTile tint="neutral" size="md">
              <Inbox className="h-5 w-5" />
            </IconTile>
            <p className="text-meta text-faint">glyph = semantic solid on semantic tint (§8)</p>
          </Card>
        </Section>

        <p className="flex items-center gap-1.5 text-meta text-faint">
          <span>Toggle</span>
          <Sun className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span aria-hidden="true">/</span>
          <Moon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>top-right — every element above must stay AA-legible in both themes.</span>
        </p>
      </main>
    </div>
  );
}
