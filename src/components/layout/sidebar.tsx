import { NavLink, useNavigate } from 'react-router-dom';
import { Moon, Plus, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/hooks/use-theme';
import { NAV_GROUPS } from './nav-config';
import logoFull from '@/assets/brand/logo-full.png';
import logoDark from '@/assets/brand/logo-dark.png';

/**
 * Desktop sidebar — DESIGN-SYSTEM.md §9/§10. Fixed 260px, surface bg, hairline
 * right; grouped nav (Overview · Work · Business · Communication · System)
 * with the active green-900 pill language of the mobile bar. The foot carries
 * the persistent "Quick add" button and the theme toggle.
 */
export function Sidebar() {
  const navigate = useNavigate();
  const dark = useTheme((state) => state.dark);
  const toggleTheme = useTheme((state) => state.toggleTheme);

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] flex-col border-r border-border bg-surface md:flex">
      <div className="flex h-16 shrink-0 items-center border-b border-border px-5">
        {/* Brand swap per theme — light logo on light, dark logo on dark. */}
        <img src={logoFull} alt="Taskmaster" className="h-8 w-auto dark:hidden" />
        <img src={logoDark} alt="Taskmaster" className="hidden h-8 w-auto dark:block" />
      </div>

      <nav aria-label="Primary" className="min-h-0 flex-1 overflow-y-auto px-3 py-4 subtle-scroll">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="mb-5 last:mb-0">
            <p className="mb-1 px-3 text-caption text-faint">{group.label}</p>
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.path}>
                  <NavLink
                    to={item.path}
                    end={item.path === '/'}
                    className={({ isActive }) =>
                      cn(
                        'flex h-11 items-center gap-3 rounded-full px-3 text-body transition-colors duration-150 ease-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                        isActive
                          ? 'bg-primary font-semibold text-primary-foreground shadow-brand'
                          : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                      )
                    }
                  >
                    <item.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-border p-4">
        <div className="flex items-center gap-2">
          <Button
            className="h-11 flex-1"
            onClick={() => navigate('/tasks?quick-add=1')}
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
            Quick add
          </Button>
          <Button
            variant="secondary"
            size="iconLg"
            onClick={toggleTheme}
            aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={dark ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {dark ? <Sun className="h-5 w-5" aria-hidden="true" /> : <Moon className="h-5 w-5" aria-hidden="true" />}
          </Button>
        </div>
      </div>
    </aside>
  );
}
