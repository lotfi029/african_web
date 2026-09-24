import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { ToastService } from './toast.service';

// B2 (docs/39 P1 item 6): show() grew an optional third `action` argument
// for the publish switch's undo. Every existing caller passes only
// (message) or (message, bad) -- these lock in that their behaviour
// (duration, no action) is unchanged.
describe('ToastService', () => {
  let toast: ToastService;

  beforeEach(() => {
    vi.useFakeTimers();
    toast = new ToastService();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('show(message) hides after 2600ms with no action, unchanged from every existing caller', () => {
    toast.show('تم الحفظ');

    expect(toast.message()).toBe('تم الحفظ');
    expect(toast.bad()).toBe(false);
    expect(toast.visible()).toBe(true);
    expect(toast.action()).toBeNull();

    vi.advanceTimersByTime(2599);
    expect(toast.visible()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(toast.visible()).toBe(false);
  });

  it('show(message, true) hides after 4000ms, unchanged from every existing error-toast caller', () => {
    toast.show('حدث خطأ', true);

    expect(toast.bad()).toBe(true);
    vi.advanceTimersByTime(3999);
    expect(toast.visible()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(toast.visible()).toBe(false);
  });

  it('show(message, false, action) stays up 5000ms and exposes the action', () => {
    const run = vi.fn();
    toast.show('نُشر', false, { label: 'تراجع', run });

    expect(toast.action()?.label).toBe('تراجع');
    vi.advanceTimersByTime(4999);
    expect(toast.visible()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(toast.visible()).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });

  it('runAction() runs the action and hides the toast immediately, without waiting out the timer', () => {
    const run = vi.fn();
    toast.show('نُشر', false, { label: 'تراجع', run });

    toast.runAction();

    expect(run).toHaveBeenCalledOnce();
    expect(toast.visible()).toBe(false);
    expect(toast.action()).toBeNull();
  });

  it('runAction() is a no-op when there is no action', () => {
    toast.show('تم الحفظ');
    expect(() => toast.runAction()).not.toThrow();
    expect(toast.visible()).toBe(true);
  });

  it('clearAction() removes the action but leaves the message visible', () => {
    const run = vi.fn();
    toast.show('نُشر', false, { label: 'تراجع', run });

    toast.clearAction();

    expect(toast.action()).toBeNull();
    expect(toast.visible()).toBe(true);
    expect(toast.message()).toBe('نُشر');
  });

  it('a later show() call restarts the timer and replaces any pending action, matching the single-slot design', () => {
    const run = vi.fn();
    toast.show('نُشر', false, { label: 'تراجع', run });
    vi.advanceTimersByTime(3000);

    toast.show('تم الحفظ');

    expect(toast.action()).toBeNull();
    vi.advanceTimersByTime(2600);
    expect(toast.visible()).toBe(false);
  });
});
