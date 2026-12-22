import { act } from '@testing-library/react'

/** Lets `ms` pass, for what must not happen in it (a second request, a late answer). What should happen: findBy or waitFor. */
export const settle = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)))
