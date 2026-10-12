import { afterEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ShellComponent } from './shell.component';
import { PageLoadingService } from '../../core/page-loading.service';

// A governance sub-page loads after the router has finished, so the bar has
// to follow PageLoadingService as well as router events.
describe('ShellComponent route bar', () => {
  afterEach(() => vi.useRealTimers());

  function render() {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    const bar = () => (fixture.nativeElement as HTMLElement).querySelector('.route-bar')!;
    return { fixture, bar, loading: TestBed.inject(PageLoadingService) };
  }

  it('shows for a page load that lasts past 150 ms, and hides when it ends', () => {
    const { fixture, bar, loading } = render();
    loading.busy.set(true);
    TestBed.tick();
    vi.advanceTimersByTime(100);
    fixture.detectChanges();
    expect(bar().classList).not.toContain('on');
    vi.advanceTimersByTime(100);
    fixture.detectChanges();
    expect(bar().classList).toContain('on');
    loading.busy.set(false);
    TestBed.tick();
    fixture.detectChanges();
    expect(bar().classList).not.toContain('on');
  });

  it('never shows for a page load that answers within 150 ms', () => {
    const { fixture, bar, loading } = render();
    loading.busy.set(true);
    TestBed.tick();
    vi.advanceTimersByTime(50);
    loading.busy.set(false);
    TestBed.tick();
    vi.advanceTimersByTime(500);
    fixture.detectChanges();
    expect(bar().classList).not.toContain('on');
  });
});
