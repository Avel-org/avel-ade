import { expect, it } from 'vitest'

// The folders, and which way imports may point:
//   components/, lib/, demo/  shared building blocks: they never import a feature
//   contract/                 what the ADE shares with the factory, written once (never imports a feature either)
//   features/<name>/          one area of the app each
//   features/desk/            the shell: composes the features and holds the state they share (desk-context.tsx).
//                             Other features may import desk-context, nothing else from the desk.
const sources = import.meta.glob<string>(['./**/*.{ts,tsx}', '!./**/*.test.*', '!./routeTree.gen.ts', '!./test/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

const imports = (text: string) => [...text.matchAll(/from '(@\/[^']+)'/g)].map((m) => m[1]!)

it('keeps shared building blocks free of features', () => {
  const wrong = Object.entries(sources).flatMap(([path, text]) =>
    /^\.\/(components|lib|demo|contract)\//.test(path)
      ? imports(text)
          .filter((i) => i.startsWith('@/features/'))
          .map((i) => `${path} imports ${i}`)
      : [],
  )
  expect(wrong).toEqual([])
})

it('lets features reach the desk only through its shared state', () => {
  const wrong = Object.entries(sources).flatMap(([path, text]) =>
    path.startsWith('./features/') && !path.startsWith('./features/desk/')
      ? imports(text)
          .filter((i) => i.startsWith('@/features/desk/') && i !== '@/features/desk/desk-context')
          .map((i) => `${path} imports ${i}`)
      : [],
  )
  expect(wrong).toEqual([])
  expect(Object.keys(sources).length).toBeGreaterThan(20) // the glob found the sources
})
