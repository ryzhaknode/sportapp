import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Тренування',
    short_name: 'Тренування',
    description: 'Два короткі тренування по черзі',
    start_url: '/',
    display: 'standalone',
    background_color: '#0e0f12',
    theme_color: '#0e0f12',
    icons: [
      {
        src: '/icons/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
    ],
  }
}
