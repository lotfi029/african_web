import { describe, expect, it, vi } from 'vitest';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, of, throwError } from 'rxjs';
import { resolveBeneficiaryPost } from './beneficiary-post.resolver';
import type { ApiService } from '../../core/api.service';
import type { BeneficiaryPost } from '../../core/api-types.public';

// docs/42 §5.3: a 404 is "not found" (the page answers 404); any other
// failure is an error (the page keeps a 200) — never the same thing.
describe('resolveBeneficiaryPost', () => {
  const post = { slug: 'amina', title: 'T' } as BeneficiaryPost;
  const apiReturning = (result: unknown) => ({ get: vi.fn(() => result) }) as unknown as ApiService & { get: ReturnType<typeof vi.fn> };

  it('resolves the post', async () => {
    const api = apiReturning(of(post));
    expect(await firstValueFrom(resolveBeneficiaryPost(api, 'amina', null))).toEqual({ post });
    expect(api.get).toHaveBeenCalledWith('/beneficiaries/amina', { preview: undefined });
  });

  it('maps a 404 to notFound', async () => {
    const api = apiReturning(throwError(() => new HttpErrorResponse({ status: 404 })));
    expect(await firstValueFrom(resolveBeneficiaryPost(api, 'nope', null))).toEqual({ notFound: true });
  });

  it('maps a 500 to error, not notFound', async () => {
    const api = apiReturning(throwError(() => new HttpErrorResponse({ status: 500 })));
    expect(await firstValueFrom(resolveBeneficiaryPost(api, 'amina', null))).toEqual({ error: true });
  });

  it('maps a network failure (status 0) to error', async () => {
    const api = apiReturning(throwError(() => new HttpErrorResponse({ status: 0 })));
    expect(await firstValueFrom(resolveBeneficiaryPost(api, 'amina', null))).toEqual({ error: true });
  });

  it('forwards ?preview=', async () => {
    const api = apiReturning(of(post));
    await firstValueFrom(resolveBeneficiaryPost(api, 'draft-post', 'tok.en'));
    expect(api.get).toHaveBeenCalledWith('/beneficiaries/draft-post', { preview: 'tok.en' });
  });
});
