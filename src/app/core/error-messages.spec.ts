import { describe, expect, it } from 'vitest';
import { messageFor, messageForProblem } from './error-messages';

// docs/42 §5.5: the two attachment conflicts, and PUBLISH_BLOCKED told apart
// by the `field` the API names.
describe('messageForProblem', () => {
  it('has both attachment 409 messages', () => {
    expect(messageFor('ATTACHMENT_EXISTS', 'ar')).toBe('هذا الملف مرفق بالفعل.');
    expect(messageFor('ATTACHMENT_LIMIT', 'en')).toBe('A post can have at most 20 attachments.');
  });
  it('PUBLISH_BLOCKED on bodyAr: add text or an attachment', () => {
    expect(messageForProblem('PUBLISH_BLOCKED', 'bodyAr', 'en')).toBe('Add text or at least one attachment before publishing.');
  });
  it('PUBLISH_BLOCKED on attachments: unpublish or add text first', () => {
    expect(messageForProblem('PUBLISH_BLOCKED', 'attachments', 'ar')).toBe('ألغِ نشر المنشور أو أضف نصًا قبل حذف آخر مرفق.');
  });
  it('falls back to the generic message for an unknown field or none', () => {
    expect(messageForProblem('PUBLISH_BLOCKED', 'somethingElse', 'en')).toBe(messageFor('PUBLISH_BLOCKED', 'en'));
    expect(messageForProblem('NOT_FOUND', undefined, 'en')).toBe(messageFor('NOT_FOUND', 'en'));
  });
});
