/** The web-node emblem: a hexagonal AI node at the centre of a web. */
export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg className="brandmark" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1.6" opacity=".55">
        <path d="M32 4v56M4 32h56M12.2 12.2l39.6 39.6M51.8 12.2L12.2 51.8" />
        <path d="M32 14l12.7 5.3L50 32l-5.3 12.7L32 50l-12.7-5.3L14 32l5.3-12.7z" />
      </g>
      <path d="M32 23.5l7.4 4.25v8.5L32 40.5l-7.4-4.25v-8.5z" fill="var(--red)" />
    </svg>
  )
}
