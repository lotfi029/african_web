import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { GateComponent } from './gate.component';
import { ApiService } from '../../core/api.service';
import { SeoService } from '../../core/seo.service';
import type { Language } from '../../core/api-types.public';

// docs/42 §5: the gate's language cards follow the same rule as the home
// strip — library when there are items, else the external site or a
// disabled card; with both, the site is a separate link.
function lang(code: string, items: number, url: string | null): Language {
  return { id: code, code, name: code, nativeName: code.toUpperCase(), direction: 'ltr', url, sortOrder: 1, libraryCounts: { audio: 0, video: items, podcast: 0, image: 0 } };
}

function render(languages: Language[]): HTMLElement {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: ApiService, useValue: { get: () => of(languages) } },
      { provide: SeoService, useValue: { set: () => {} } },
      { provide: ActivatedRoute, useValue: { data: of({ home: null }) } },
    ],
  });
  const fixture = TestBed.createComponent(GateComponent);
  fixture.detectChanges();
  return fixture.nativeElement;
}

describe('GateComponent', () => {
  it('opens the library for a language with items', () => {
    const el = render([lang('ha', 2, null)]);
    expect(el.querySelector('.gate > a')?.getAttribute('href')).toBe('/ar/library/videos?itemLang=ha');
  });

  it('keeps the external site for a language without items', () => {
    const el = render([lang('sw', 0, 'https://sw.example.org')]);
    expect(el.querySelector('.gate > a')?.getAttribute('href')).toBe('https://sw.example.org');
  });

  it('keeps the disabled card for a language with neither', () => {
    const el = render([lang('so', 0, null)]);
    expect(el.querySelector<HTMLButtonElement>('.gate > button')?.disabled).toBe(true);
  });

  it('shows the site as a separate link, never nested, when a language has both', () => {
    const el = render([lang('ha', 1, 'https://ha.example.org')]);
    const cell = el.querySelector('.gate-cell')!;
    const [card, visit] = [...cell.querySelectorAll(':scope > a')];
    expect(card.getAttribute('href')).toBe('/ar/library/videos?itemLang=ha');
    expect(visit.getAttribute('href')).toBe('https://ha.example.org');
    expect(card.querySelector('a')).toBeNull();
  });
});
