export function Logo({ size = 40 }: { size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/icon.svg" width={size} height={size} alt="Modo Albiceleste" />;
}

export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={`font-display leading-none tracking-wide ${className}`}>MODO ALBICELESTE</span>;
}
