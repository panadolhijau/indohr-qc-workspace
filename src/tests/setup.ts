import '@testing-library/jest-dom/vitest';

const isBrowserLike = typeof window !== 'undefined';

// jsdom does not implement URL.createObjectURL / revokeObjectURL or
// IntersectionObserver. The app relies on both for lazy image previews.
// These lightweight stand-ins are enough for component tests that check
// wiring and state, not pixel-perfect rendering.
if (isBrowserLike && !('createObjectURL' in URL)) {
  // @ts-expect-error jsdom has no implementation
  URL.createObjectURL = () => 'blob:mock-url';
}
if (isBrowserLike && !('revokeObjectURL' in URL)) {
  // @ts-expect-error jsdom has no implementation
  URL.revokeObjectURL = () => {};
}

if (isBrowserLike && typeof window.IntersectionObserver === 'undefined') {
  class MockIntersectionObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  // @ts-expect-error simplified mock, enough for LazyThumb's usage
  window.IntersectionObserver = MockIntersectionObserver;
}
