/**
 * The Management rail's bottom menu, for tests that act through it: the manager's head ("Management fiók") opens it,
 * and it holds "Vissza a Centerbe" and "Management kilépés".
 */
import { fireEvent, screen, within } from '@testing-library/react'

/** Opens the manager's menu and returns it. */
export async function openManagerMenu(): Promise<HTMLElement> {
  fireEvent.click(await screen.findByRole('button', { name: 'Management fiók' }))
  return screen.findByRole('menu')
}

/** The frame's own "Management kilépés": open the manager's menu and click it. */
export async function leaveManagement(): Promise<void> {
  const menu = await openManagerMenu()
  fireEvent.click(within(menu).getByRole('menuitem', { name: 'Management kilépés' }))
}
