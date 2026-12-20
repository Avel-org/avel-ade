import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { expect, it } from 'vitest'

import { renderApp } from '@/test/render'

// The flows behind the buttons: pre-flight, hand back, the file tree, focus, the palette and settings.

async function open() {
  await renderApp()
  await screen.findByRole('region', { name: 'Editor' })
}

const command = async (name: RegExp) => {
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
  fireEvent.click(await screen.findByRole('option', { name }))
}

it('pre-flight fails while the locked test fails, and hand back waits for it', async () => {
  await open()
  fireEvent.click(screen.getByRole('button', { name: 'Run pre-flight' }))
  expect(await screen.findByRole('tablist', { name: 'Output' })).toBeTruthy()
  expect(await screen.findByText(/Pre-flight failed \(not verified\)\. Fix/, {}, { timeout: 3000 })).toBeTruthy()
  expect(screen.getByText(/6 decide at Gate 5 · only the factory runs them/)).toBeTruthy()

  // the top bar's one next step stays Run pre-flight; Hand back is still in the palette
  expect(screen.queryByRole('button', { name: 'Hand back' })).toBeNull()
  await command(/Hand back/)
  const sheet = await screen.findByRole('dialog', { name: /Hand back M4/ })
  expect(within(sheet).getByText('3f2c91e on m4-refunds')).toBeTruthy()
  expect((within(sheet).getByRole('button', { name: 'Hand back…' }) as HTMLButtonElement).disabled).toBe(true)
})

it('after the fix, pre-flight passes, hand back confirms in two steps, and the receipt checks', async () => {
  await open()
  await command(/Accept Iyo’s suggestion/)
  expect(await screen.findByRole('button', { name: /No problems/ })).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Run pre-flight' }))
  await screen.findByText(/Pre-flight passed \(not verified\)\. Ready/, {}, { timeout: 3000 })
  fireEvent.click(screen.getByRole('button', { name: 'Hand back' }))
  const sheet = await screen.findByRole('dialog', { name: /Hand back M4/ })
  fireEvent.click(within(sheet).getByRole('button', { name: 'Hand back…' }))
  expect(within(sheet).queryByRole('textbox', { name: /^Add something/ })).toBeNull() // the note is locked once confirmed
  fireEvent.click(within(sheet).getByRole('button', { name: 'Send to the factory' }))
  const check = await within(sheet).findByRole('button', { name: /Check the proof/ }, { timeout: 5000 })

  fireEvent.click(check)
  expect(await within(sheet).findByText('CHECKED')).toBeTruthy()
  fireEvent.click(within(sheet).getByRole('button', { name: 'Try a tampered copy' }))
  expect(await within(sheet).findByText('VOID')).toBeTruthy()
})

it('the file tree opens demo files and says so for the rest', async () => {
  await open()
  fireEvent.keyDown(window, { key: 'b', ctrlKey: true })
  const tree = await screen.findByRole('list', { name: 'Files' })
  fireEvent.click(within(tree).getByRole('button', { name: /routes\.ts/ }))
  expect(await screen.findByRole('tab', { name: /routes\.ts/ })).toBeTruthy()
  fireEvent.click(within(tree).getByRole('button', { name: 'email' }))
  fireEvent.click(await within(tree).findByRole('button', { name: /send\.ts/ }))
  expect(await screen.findByText(/send\.ts is outside this demo/)).toBeTruthy()
})

it('a problem opens the locked test', async () => {
  await open()
  fireEvent.click(screen.getByRole('button', { name: /1 problem/ }))
  fireEvent.click(await screen.findByRole('button', { name: /still refunded/ }))
  expect((await screen.findByRole('tab', { name: /window\.spec\.ts/ })).getAttribute('aria-selected')).toBe('true')
})

it('only the code hides every dock, and Esc leaves', async () => {
  await open()
  fireEvent.click(screen.getByRole('button', { name: /^Only the code/ }))
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Agent' })).toBeNull())
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(await screen.findByRole('region', { name: 'Agent' })).toBeTruthy()
})

it('Ctrl+P goes to a file, and the palette changes the mode', async () => {
  await open()
  fireEvent.keyDown(window, { key: 'p', ctrlKey: true })
  fireEvent.click(await screen.findByRole('option', { name: /routes\.ts/ }))
  expect(await screen.findByRole('tab', { name: /routes\.ts/ })).toBeTruthy()
  await command(/^Agent drives/)
  await waitFor(() =>
    expect(screen.getByRole('radio', { name: 'Agent drives' }).getAttribute('aria-checked')).toBe('true'),
  )
})

it('settings open on the right section from the agent picker', async () => {
  await open()
  fireEvent.keyDown(window, { key: 'b', ctrlKey: true })
  fireEvent.click(await screen.findByRole('button', { name: 'Settings' }))
  const sheet = await screen.findByRole('dialog', { name: 'Settings' })
  expect(within(sheet).getByRole('tab', { name: 'Appearance' }).getAttribute('aria-selected')).toBe('true')
  fireEvent.click(within(sheet).getByRole('tab', { name: 'settings.json' }))
})

it('shows only the commands in the palette, and keeps the keys in Settings', async () => {
  await open()
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
  const palette = await screen.findByRole('dialog', { name: 'Commands' })
  expect(palette.querySelector('[cmdk-group-heading], [data-slot="kbd"], [placeholder]')).toBeNull()
  expect(within(palette).getByRole('combobox', { name: 'Command' })).toBeTruthy()
  fireEvent.click(within(palette).getByRole('option', { name: /Keyboard shortcuts/ }))
  const sheet = await screen.findByRole('dialog', { name: 'Settings' })
  expect(within(sheet).getByRole('tab', { name: 'Shortcuts', selected: true })).toBeTruthy()
  expect(within(sheet).getByText('Go to file')).toBeTruthy()
})

it('lets you change an agent’s character, and reset it', async () => {
  await open()
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
  fireEvent.click(
    within(await screen.findByRole('dialog', { name: 'Commands' })).getByRole('option', { name: /Settings/ }),
  )
  const sheet = await screen.findByRole('dialog', { name: 'Settings' })
  fireEvent.mouseDown(within(sheet).getByRole('tab', { name: 'Coding agents' }))
  fireEvent.click(await within(sheet).findByRole('button', { name: 'Change Iyo’s character' }))
  const builder = await screen.findByRole('dialog', { name: 'Iyo’s character' })
  // Iyo comes as a teal capsule with two eyes and an antenna
  expect(within(builder).getByRole('radio', { name: 'Capsule' }).getAttribute('aria-checked')).toBe('true')
  expect(within(builder).getByRole('button', { name: /Reset/ })).toHaveProperty('disabled', true)
  fireEvent.click(within(builder).getByRole('radio', { name: 'Hex' }))
  fireEvent.click(within(builder).getByRole('radio', { name: 'Lilac' }))
  expect(within(builder).getByRole('radio', { name: 'Hex' }).getAttribute('aria-checked')).toBe('true')
  expect(JSON.parse(localStorage.getItem('avel.ade.characters') ?? '{}').Iyo).toMatchObject({ body: 'hex', colour: 4 })
  fireEvent.click(within(builder).getByRole('button', { name: /Reset/ }))
  expect(within(builder).getByRole('radio', { name: 'Capsule' }).getAttribute('aria-checked')).toBe('true')
})

it('shows the driver’s state in its character, and hops when you ask it something', async () => {
  await open()
  const key = screen.getByRole('button', { name: /Talking to Iyo/ })
  const face = () => key.querySelector('[data-slot="agent-character"]')
  expect(face()?.getAttribute('data-mood')).toBe('needs') // its suggestion waits on you
  expect(key.querySelector('.char-hop')).toBeNull()
  fireEvent.change(screen.getByRole('textbox', { name: 'Ask Iyo about this module' }), { target: { value: 'Why?' } })
  fireEvent.submit(screen.getByRole('textbox', { name: 'Ask Iyo about this module' }).closest('form')!)
  expect(key.querySelector('.char-hop')).not.toBeNull()
})

it('hand back carries a handover note: the agent’s gaps stay, yours can go, and it locks once confirmed', async () => {
  await open()
  await command(/Hand back/)
  const sheet = await screen.findByRole('dialog', { name: /Hand back M4/ })
  const notChecked = within(sheet).getByRole('list', { name: 'Not checked' })
  expect(within(notChecked).getAllByRole('listitem')).toHaveLength(3)
  expect(within(notChecked).queryByRole('button', { name: /Remove/ })).toBeNull() // the agent's lines can't be removed
  expect(within(sheet).getByText('3 checked · 3 not checked')).toBeTruthy()

  fireEvent.change(within(sheet).getByRole('textbox', { name: 'Add something nobody checked' }), {
    target: { value: 'Partial refunds' },
  })
  fireEvent.click(within(sheet).getAllByRole('button', { name: 'Add' })[1])
  expect(within(sheet).getByText('3 checked · 4 not checked')).toBeTruthy()
  fireEvent.click(within(sheet).getByRole('button', { name: 'Remove “Partial refunds”' }))
  expect(within(sheet).getByText('3 checked · 3 not checked')).toBeTruthy()
})
