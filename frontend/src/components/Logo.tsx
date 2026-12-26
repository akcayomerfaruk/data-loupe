/** Büyüteç içinde üç çubuk. Aynı çizim `public/favicon.png` içindedir. */
export function Logo({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.1}
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="10.5" cy="10.5" r="8.4" />
      <path d="M16.6 16.6 21.6 21.6M7.2 13.8v-2.4M10.5 13.8V6.8M13.8 13.8V9.4" />
    </svg>
  )
}
