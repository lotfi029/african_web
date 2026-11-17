import { describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminApiService } from '../../../core/admin-api.service';
import { LibraryWizardComponent } from './library-wizard.component';
import { formatClock, parseClock } from './library-admin';

describe('clock helpers', () => {
  it('formats seconds as m:ss or h:mm:ss', () => {
    expect(formatClock(65)).toBe('1:05');
    expect(formatClock(3725)).toBe('1:02:05');
    expect(formatClock(null)).toBe('');
  });
  it('parses m:ss, h:mm:ss and plain minutes', () => {
    expect(parseClock('1:05')).toBe(65);
    expect(parseClock('1:02:05')).toBe(3725);
    expect(parseClock('12')).toBe(720);
    expect(parseClock('1:75')).toBeNull();
    expect(parseClock('abc')).toBeNull();
    expect(parseClock('')).toBeNull();
  });
});

describe('LibraryWizardComponent', () => {
  function setup(resolveReply: object) {
    const api = {
      raw: vi.fn().mockReturnValue(of(resolveReply)),
      list: vi.fn().mockReturnValue(of({ data: [], total: 0, page: 1, limit: 20 })),
      create: vi.fn().mockReturnValue(of({})),
      update: vi.fn().mockReturnValue(of({})),
      get: vi.fn().mockReturnValue(of({})),
    };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: AdminApiService, useValue: api }],
    });
    TestBed.overrideComponent(LibraryWizardComponent, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(LibraryWizardComponent);
    return { fixture, cmp: fixture.componentInstance, api };
  }

  const spotify = { sourceType: 'spotify', providerRef: 'x', embedUrl: 'https://open.spotify.com/embed/episode/x', title: 'Episode title', artworkUrl: null, durationSeconds: 1800, duplicateOf: null };

  it('moves a new item to a section that accepts the pasted link (Spotify under Videos → Audio)', () => {
    const { fixture, cmp } = setup(spotify);
    fixture.componentRef.setInput('initialType', 'video');
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    cmp.onLinkInput('https://open.spotify.com/episode/x');
    cmp.resolve();
    expect(cmp.type()).toBe('audio');
    expect(cmp.compatible()).toBe(true);
    expect(cmp.typeOptions().find((t) => t.type === 'video')?.off).toBe(true);
  });

  it('fills empty fields from the provider without overwriting the editor’s text', () => {
    const { fixture, cmp } = setup(spotify);
    fixture.componentRef.setInput('initialType', 'podcast');
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    cmp.set('titleAr', 'عنوان المحرّر');
    cmp.onLinkInput('https://open.spotify.com/episode/x');
    cmp.resolve();
    cmp.next();
    expect(cmp.draft()['titleAr']).toBe('عنوان المحرّر');
    expect(cmp.draft()['durationSeconds']).toBe(1800);
    expect(cmp.auto().has('durationSeconds')).toBe(true);
  });

  it('on edit sends only the changed fields — never the untouched link (the cover-overwrite bug)', () => {
    const { fixture, cmp, api } = setup(spotify);
    fixture.componentRef.setInput('row', {
      id: '7', slug: 'ep-7', type: 'podcast', titleAr: 'قديم', languageCode: 'ha', sourceUrl: 'https://open.spotify.com/episode/x',
      embedUrl: 'https://open.spotify.com/embed/episode/x', coverAssetId: '42', isPublished: true, isFeatured: false,
    });
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    cmp.set('titleAr', 'جديد');
    cmp.save('keep');
    expect(api.update).toHaveBeenCalledWith('library', '7', { titleAr: 'جديد' });
  });

  it('a new book needs a PDF or a valid link before step 2', () => {
    const { fixture, cmp } = setup({});
    fixture.componentRef.setInput('initialType', 'book');
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    expect(cmp.stepValid()).toBe(false);
    cmp.set('externalUrl', 'not a link');
    expect(cmp.stepValid()).toBe(false);
    cmp.set('externalUrl', 'https://example.org/book.pdf');
    expect(cmp.stepValid()).toBe(true);
  });

  it('creates a draft unpublished and only with the type’s own keys', () => {
    const { fixture, cmp, api } = setup({});
    fixture.componentRef.setInput('initialType', 'file');
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    cmp.set('externalUrl', '/ar/contact');
    cmp.set('titleAr', 'ملف');
    cmp.set('presenterAr', 'should not be sent');
    cmp.save('draft');
    const [collection, body] = api.create.mock.calls[0];
    expect(collection).toBe('library-documents');
    expect(body).toMatchObject({ type: 'file', titleAr: 'ملف', externalUrl: '/ar/contact', isPublished: false });
    expect(body).not.toHaveProperty('presenterAr');
  });
});
