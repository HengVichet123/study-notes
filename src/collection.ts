// The home page is a collection of pages for my classes: note readers, single
// notes, standalone apps (public/apps/<slug>/), talks, ...
// Add one entry here and it shows up as a card, grouped by `group`.
import { notes } from './notes'

export type Kind = 'Notes' | 'Paper note' | 'App' | 'Talk' | 'Page'

export interface Item {
  id: string
  group: string // the class it belongs to
  kind: Kind
  title: string
  summary: string
  to?: string // route inside this site, e.g. '/notes'
  href?: string // full URL or an app folder (see appUrl)
  meta?: string // small line under the summary
}

export const appUrl = (slug: string) => `${import.meta.env.BASE_URL}apps/${slug}/`

const seminarNotes = notes.filter((n) => !n.slug.startsWith('honda-'))

export const items: Item[] = [
  {
    id: 'seminar-notes',
    group: 'Computer vision seminar',
    kind: 'Notes',
    title: 'Seminar notes',
    summary: 'Gradients, Sobel, descriptors, HOG, Harris, SIFT, BP and SGM, epipolar geometry. Step by step, with figures.',
    to: '/notes',
    meta: `${seminarNotes.length} notes`,
  },
  {
    id: 'singer-2022',
    group: 'Honda seminar · paper reading',
    kind: 'Paper note',
    title: 'From photos to sketches (Singer et al. 2022)',
    summary: 'A CNN trained on photos fails on drawings of the same objects. Which layer breaks, and why.',
    to: '/honda-1-photos-to-sketches',
    meta: 'Journal of Vision 2022',
  },
  {
    id: 'photos-to-sketches-app',
    group: 'Honda seminar · paper reading',
    kind: 'App',
    title: 'Photos to sketches rerun',
    summary: 'VGG-16 on photos, drawings and sketches: pick a layer, see every image and its answer.',
    href: appUrl('photos-to-sketches'),
    meta: 'Experiment 1 rerun',
  },
  {
    id: 'vgg-block1',
    group: 'Honda seminar · paper reading',
    kind: 'App',
    title: 'VGG-16 block 1, animated',
    summary: 'What one block does to a real photo: conv1-1, ReLU, conv1-2, Pool1, with the network’s own filters and maps.',
    href: appUrl('vgg-block1'),
    meta: 'Animated slide',
  },
]

export const groups: { group: string; items: Item[] }[] = []
for (const it of items) {
  const g = groups.find((x) => x.group === it.group)
  if (g) g.items.push(it)
  else groups.push({ group: it.group, items: [it] })
}
