import { configure } from '@testing-library/react'

/*
 * findBy* and waitFor give up after 1 s by default. A whole-app render takes a few hundred milliseconds alone and more
 * than 1 s under the full parallel run on a busy machine (the account menu's Management kilépés: 340-530 ms alone,
 * failed at 1 s in the 2026-12-04 review's baseline), so they wait up to 3 s: still under the 5 s test timeout, so a
 * miss fails with the page printed, not as a bare time-out.
 */
configure({ asyncUtilTimeout: 3000 })
