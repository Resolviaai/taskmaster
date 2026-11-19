import type { Config } from 'tailwindcss';
import animate from 'tailwindcss-animate';

/**
 * Design tokens — source of truth: docs/design/DESIGN-SYSTEM.md (§2–§7).
 *
 * Theme-adaptive semantic colors (background, primary, border, pill tints…)
 * live as CSS variables in src/index.css (light `:root` + `.dark` overrides).
 * Brand scales (green/lime/sage + semantic red/amber/teal) are static HEX.
 *
 * Token → class mapping notes:
 * - design `text-secondary` (#55645A)  → `text-muted-foreground`
 * - design `text-muted`     (#8B958B)  → `text-faint`
 * - design `text-disabled`  (#B9C1B8)  → `text-disabled`
 * - design `surface-muted`  (#F1F3EC)  → `bg-secondary` / `bg-muted`
 * - status/priority pills              → `bg-pill-*` / `text-pill-*-text`
 */
export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Semantic, theme-adaptive (defined as CSS vars in index.css)
        border: 'var(--border)',
        input: 'var(--input)',
        ring: 'var(--ring)',
        background: 'var(--background)',
        foreground: 'var(--foreground)',
        primary: {
          DEFAULT: 'var(--primary)',
          foreground: 'var(--primary-foreground)',
        },
        secondary: {
          DEFAULT: 'var(--secondary)',
          foreground: 'var(--secondary-foreground)',
        },
        muted: {
          DEFAULT: 'var(--muted)',
          foreground: 'var(--muted-foreground)',
        },
        accent: {
          DEFAULT: 'var(--accent)',
          foreground: 'var(--accent-foreground)',
        },
        destructive: {
          DEFAULT: 'var(--destructive)',
          foreground: 'var(--destructive-foreground)',
        },
        card: {
          DEFAULT: 'var(--card)',
          foreground: 'var(--card-foreground)',
        },
        popover: {
          DEFAULT: 'var(--popover)',
          foreground: 'var(--popover-foreground)',
        },
        surface: {
          DEFAULT: 'var(--surface)',
          muted: 'var(--surface-muted)',
        },
        faint: 'var(--faint)',
        disabled: 'var(--disabled)',

        // Brand green scale (§2.2) — overrides Tailwind's default green
        green: {
          50: '#F0F7EE',
          100: '#E2F0DF',
          200: '#C9E4C5',
          300: '#A5D1A0',
          400: '#78BD7E',
          500: '#4CA964',
          600: '#338A4D',
          700: '#27693D',
          800: '#1F5535',
          900: '#1D3B2A',
          950: '#142A1E',
        },
        lime: { 300: '#C9E97E' },
        red: { 100: '#FAE3E3', 600: '#D64545' },
        amber: { 100: '#FBF0D7', 600: '#C08A2D' },
        teal: { 100: '#DDF0EE', 600: '#2E8F87' },
        sage: { 300: '#A9C5A0', 600: '#7EA878' },

        // Status / priority pill tints (§2.5, §2.6) — theme-adaptive
        pill: {
          success: 'var(--pill-success-bg)',
          'success-text': 'var(--pill-success-text)',
          completed: 'var(--pill-completed-bg)',
          'completed-text': 'var(--pill-completed-text)',
          warn: 'var(--pill-warn-bg)',
          'warn-text': 'var(--pill-warn-text)',
          muted: 'var(--pill-muted-bg)',
          'muted-text': 'var(--pill-muted-text)',
          danger: 'var(--pill-danger-bg)',
          'danger-text': 'var(--pill-danger-text)',
          info: 'var(--pill-info-bg)',
          'info-text': 'var(--pill-info-text)',
          solid: 'var(--pill-solid-bg)',
          'solid-text': 'var(--pill-solid-text)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: [
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          '"Liberation Mono"',
          '"Courier New"',
          'monospace',
        ],
      },
      fontSize: {
        // Typography roles (§3)
        display: ['28px', { lineHeight: '34px', fontWeight: '800' }],
        h1: ['24px', { lineHeight: '30px', fontWeight: '700' }],
        hero: ['34px', { lineHeight: '39px', fontWeight: '800' }],
        h2: ['17px', { lineHeight: '24px', fontWeight: '700' }],
        stat: ['18px', { lineHeight: '24px', fontWeight: '700' }],
        body: ['15px', { lineHeight: '22px', fontWeight: '500' }],
        meta: ['13px', { lineHeight: '18px', fontWeight: '400' }],
        caption: ['12px', { lineHeight: '16px', fontWeight: '600' }],
      },
      borderRadius: {
        // Radius system (§5)
        xs: '8px',
        sm: '12px',
        md: '16px',
        lg: '24px',
        full: '9999px',
      },
      boxShadow: {
        // Shadows (§6) — backed by theme-adaptive CSS vars in src/index.css
        card: 'var(--shadow-card)',
        float: 'var(--shadow-float)',
        brand: 'var(--shadow-brand)',
      },
      transitionTimingFunction: {
        // §12 easing — fast-in, gentle-out
        brand: 'cubic-bezier(0.2, 0, 0, 1)',
      },
      keyframes: {
        'accordion-down': {
          from: { height: '0' },
          to: { height: 'var(--radix-accordion-content-height)' },
        },
        'accordion-up': {
          from: { height: 'var(--radix-accordion-content-height)' },
          to: { height: '0' },
        },
      },
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
      },
    },
  },
  plugins: [animate],
} satisfies Config;
