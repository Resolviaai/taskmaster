import { describe, expect, it } from 'vitest';

import {
  coFounderOf,
  founderMascotLabel,
  mascotUrl,
  poseForNotification,
  resolveFounderIdentity,
} from '@/lib/mascots';

describe('mascots notification helpers', () => {
  it('resolves Rohit and Adarsh from full name or email (including spelling variants)', () => {
    expect(resolveFounderIdentity('Rohit Bag', 'rohit@resolvia.ai')).toBe('rohit');
    expect(resolveFounderIdentity('Adarsh Singh Chauhan', 'adarsh@resolvia.ai')).toBe('adarsh');
    expect(resolveFounderIdentity(null, 'aadarsh.chauhan@gmail.com')).toBe('adarsh');
    expect(resolveFounderIdentity(null, 'aakash12609@gmail.com')).toBe('adarsh');
    expect(resolveFounderIdentity('', null)).toBe('rohit');
  });

  it('always swaps to the co-founder mascot (Rohit sees Adarsh, Adarsh sees Rohit)', () => {
    const rohit = resolveFounderIdentity('Rohit Bag', 'rohit@resolvia.ai');
    const adarsh = resolveFounderIdentity('Adarsh Singh Chauhan', 'adarsh@resolvia.ai');

    expect(coFounderOf(rohit)).toBe('adarsh');
    expect(coFounderOf(adarsh)).toBe('rohit');
    expect(founderMascotLabel(coFounderOf(rohit))).toBe('Adarsh');
    expect(founderMascotLabel(coFounderOf(adarsh))).toBe('Rohit');
  });

  it('selects expressive poses by notification type and urgency', () => {
    expect(poseForNotification('task_escalated', 'high')).toBe('18-deadline');
    expect(poseForNotification('nudge', 'urgent')).toBe('18-deadline');
    expect(poseForNotification('nudge', 'high')).toBe('17-reminder');
    expect(poseForNotification('nudge', 'normal')).toBe('01-wave');
    expect(poseForNotification('task_due', 'normal')).toBe('17-reminder');
    expect(poseForNotification('task_assigned', 'normal')).toBe('02-point');
    expect(poseForNotification('finance', 'normal')).toBe('19-progress');
    expect(poseForNotification('system', 'low')).toBe('05-thinking');
  });

  it('resolves mascot asset URLs for both founders', () => {
    expect(mascotUrl('adarsh', '17-reminder')).toContain('adarsh/pose-17-reminder.png');
    expect(mascotUrl('rohit', '18-deadline')).toContain('rohit/pose-18-deadline.png');
  });
});
