import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'

// jsdom lacks matchMedia; DayBloom reads it for theme and layout.
if (!window.matchMedia) {
  window.matchMedia = (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }) as MediaQueryList
}

// jsdom logs "not implemented" for scrolling; replace it with a no-op.
window.scrollTo = (() => {}) as typeof window.scrollTo
Element.prototype.scrollTo = Element.prototype.scrollTo ?? function scrollTo() {}
Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? function scrollIntoView() {}
