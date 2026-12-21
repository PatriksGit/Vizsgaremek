import { toast } from 'sonner'
import { vi } from 'vitest'

/** Takes the place of sonner's toasts: nothing is drawn, the test asks what was said. Importing it is enough. */
export const toastMock = { success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }
Object.assign(toast, toastMock)
