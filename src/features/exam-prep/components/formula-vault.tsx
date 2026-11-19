import * as React from 'react';
import { BookOpen, Copy, Plus, Search, Star, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/common';
import type { ExamType } from '@/schemas/exam-prep.schema';
import type { ExamFormulaFactRow } from '@/features/exam-prep/services/exam-prep.service';

export interface FormulaVaultProps {
  examType: ExamType;
  formulas: ExamFormulaFactRow[];
  onOpenAdd: () => void;
  onDelete: (formulaId: string) => void;
}

export function FormulaVault({ examType, formulas, onOpenAdd, onDelete }: FormulaVaultProps) {
  const toast = useToast();
  const [search, setSearch] = React.useState('');
  const [selectedSubject, setSelectedSubject] = React.useState('all');

  const uniqueSubjects = React.useMemo(() => {
    return Array.from(new Set(formulas.map((f) => f.subject))).filter(Boolean);
  }, [formulas]);

  const filtered = React.useMemo(() => {
    return formulas.filter((f) => {
      if (selectedSubject !== 'all' && f.subject !== selectedSubject) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          f.title.toLowerCase().includes(q) ||
          f.topic.toLowerCase().includes(q) ||
          f.content.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [formulas, selectedSubject, search]);

  const handleCopy = (content: string) => {
    void navigator.clipboard.writeText(content);
    toast.success('Formula copied to clipboard');
  };

  return (
    <div className="space-y-4">
      {/* Search and control bar */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search equations, topics..."
              className="pl-9 h-10"
            />
          </div>

          {uniqueSubjects.length > 1 ? (
            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="h-10 rounded-sm border border-input bg-card px-3 text-[12px] font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="all">All Subjects ({formulas.length})</option>
              {uniqueSubjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        <Button variant="primary" size="sm" onClick={onOpenAdd} className="min-h-[40px] shrink-0">
          <Plus className="h-4 w-4" />
          <span>Add {examType === 'jee' ? 'Formula' : 'Fact / Rule'}</span>
        </Button>
      </div>

      {/* Formulas Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-md border border-dashed border-border p-8 text-center bg-card/50">
          <BookOpen className="mx-auto h-8 w-8 text-muted-foreground/60" />
          <h4 className="mt-2 text-[14px] font-semibold text-foreground">
            {search || selectedSubject !== 'all' ? 'No formulas match search' : 'Formula Vault is empty'}
          </h4>
          <p className="mt-1 text-[12px] text-muted-foreground max-w-sm mx-auto">
            Save tricky derivations, shortcut tricks, and high-yield equations here for morning revision.
          </p>
          <Button variant="tinted" size="sm" onClick={onOpenAdd} className="mt-4">
            <Plus className="h-4 w-4" />
            <span>Save First Equation</span>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="rounded-md bg-card p-4 border border-border shadow-card space-y-2.5 flex flex-col justify-between"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold text-green-700 dark:text-green-300 uppercase tracking-wider">
                      {item.subject} • {item.topic}
                    </span>
                    <h4 className="text-[14px] font-bold text-foreground mt-0.5">{item.title}</h4>
                  </div>
                  <Star className="h-4 w-4 text-amber-500 fill-amber-500/20 shrink-0" />
                </div>

                <pre className="rounded bg-secondary/80 p-3 font-mono text-[12px] text-foreground leading-relaxed whitespace-pre-wrap overflow-x-auto border border-border">
                  {item.content}
                </pre>
              </div>

              <div className="flex items-center justify-between border-t border-border pt-2 text-[12px]">
                <button
                  type="button"
                  onClick={() => handleCopy(item.content)}
                  className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground text-[11px] font-medium"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy</span>
                </button>

                <button
                  type="button"
                  aria-label="Delete formula"
                  onClick={() => onDelete(item.id)}
                  className="p-1 rounded text-muted-foreground hover:text-rose-500 transition-colors"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
