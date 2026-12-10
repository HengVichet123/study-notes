// Standalone apps live in public/apps/<slug>/index.html and are copied as-is.
// Add one entry here so it shows in the sidebar and on the home page.
export interface AppMeta {
  slug: string
  title: string
  summary: string
}

export const apps: AppMeta[] = [
  {
    slug: 'photos-to-sketches',
    title: 'Photos to sketches rerun',
    summary: 'VGG-16 on photos, drawings and sketches: pick a layer, see every image and answer (Singer et al. 2022).',
  },
]

export const appUrl = (slug: string) => `${import.meta.env.BASE_URL}apps/${slug}/`
