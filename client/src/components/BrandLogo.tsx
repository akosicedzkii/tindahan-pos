export function BrandLogo({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <img
      src="/icon.svg"
      alt="TindahanPOS logo"
      className={`${className} shrink-0 rounded-xl object-cover`}
    />
  );
}
