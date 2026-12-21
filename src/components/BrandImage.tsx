import { useState } from 'react';
import { Flame } from 'lucide-react';

interface BrandImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function BrandImage({ src, alt, className = '', fallbackTitle }: BrandImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#1B1133] via-[#120B24] to-[#261642] text-[#F5C147]/80 ${className}`}
      >
        <Flame className="w-8 h-8" />
        {fallbackTitle ? (
          <span className="text-xs font-medium text-slate-300 tracking-wide px-4 text-center">{fallbackTitle}</span>
        ) : null}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
