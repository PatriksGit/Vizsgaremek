import { fakeMatchMedia } from './media'

/** jsdom lacks these browser APIs; the components only need them to exist. setup.ts calls it once for every test file. */
export function stubBrowserApis() {
  window.matchMedia ??= fakeMatchMedia(() => false)
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
  document.elementFromPoint ??= () => null
  // Base UI's checkbox clicks its hidden input with a PointerEvent.
  window.PointerEvent ??= class extends MouseEvent {} as unknown as typeof PointerEvent
  window.scrollTo = () => {}
  // jsdom has no scrollIntoView (the e-mail form scrolls itself into view); a test that checks the call spies on it.
  Element.prototype.scrollIntoView ??= () => {}
  // The Management menu opens a sign-in popup when window.open gives a window; null (blocked) keeps the plain
  // check-and-redirect path the older tests were written for. The popup tests stub their own.
  window.open = () => null
  // react-router's data router builds a Node Request with jsdom's AbortSignal, which Node refuses.
  // The app has no loaders, so the signal is dropped.
  const NodeRequest = globalThis.Request
  if (!(NodeRequest as { stubbed?: boolean }).stubbed) {
    globalThis.Request = class extends NodeRequest {
      static stubbed = true
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        const { signal: _signal, ...rest } = init ?? {}
        void _signal
        super(input, rest)
      }
    } as typeof Request
  }
}
