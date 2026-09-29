import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LanguageStripComponent } from './language-strip.component';
import type { Language } from '../../../core/api-types.public';

// docs/42 §5: each chip opens its language's library on the first type with
// items, filtered by ?itemLang=; a language with 0 items shows "soon".
function lang(code: string, audio: number, video: number): Language {
  return { id: code, code, name: code, nativeName: code.toUpperCase(), direction: 'ltr', url: null, sortOrder: 1, libraryCounts: { audio, video, podcast: 0, image: 0 } };
}

describe('LanguageStripComponent', () => {
  function render(languages: Language[]): HTMLElement {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(LanguageStripComponent);
    fixture.componentRef.setInput('languages', languages);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  it('links a language to its filtered library on the first type with items', () => {
    const el = render([lang('ha', 2, 1), lang('am', 0, 3)]);
    const links = [...el.querySelectorAll<HTMLAnchorElement>('.langs a')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/ar/library/audios?itemLang=ha', '/ar/library/videos?itemLang=am']);
  });

  it('shows a language with 0 items as "soon", not a link', () => {
    const el = render([lang('so', 0, 0)]);
    expect(el.querySelector('.langs a')).toBeNull();
    expect(el.querySelector('.langs-soon')?.textContent).toContain('SO');
    expect(el.querySelector('.langs-soon small')?.textContent).toContain('قريبًا');
  });

  it('keeps the "all languages" button on the gate', () => {
    const el = render([lang('ha', 1, 0)]);
    expect(el.querySelector('a.btn')?.getAttribute('href')).toBe('/ar/gate');
  });
});
