/// <reference types="vite/client" />
const images = import.meta.glob<string>('../../assets/explore/*.webp', { eager: true, import: 'default' })
export const exploreCovers = Object.fromEntries(
  Object.entries(images).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -'.webp'.length), url])
)
