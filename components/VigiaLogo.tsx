"use client";

interface VigiaLogoProps {
  compact?: boolean;
}

/**
 * Topographic contour / cartographic radar mark inspired by Swiss elevation maps.
 * Clean hairline strokes in primary charcoal ink — zero generic icon boxes.
 */
export function VigiaLogo({ compact = false }: VigiaLogoProps) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        viewBox="0 0 36 36"
        className={compact ? "h-6 w-6 shrink-0" : "h-7 w-7 shrink-0"}
        fill="none"
        aria-hidden="true"
      >
        {/* Outer topographic contour */}
        <path
          d="M18 3.2C25.6 3.2 31.8 8.4 32.8 15.8C33.7 22.8 29.2 31.2 21.4 32.6C13.6 34 6.2 28.6 4.4 20.8C2.7 13.4 9.6 3.2 18 3.2Z"
          stroke="#18181B"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        {/* Mid contour */}
        <path
          d="M18.2 7.2C23.8 7.4 28.4 11.4 29 17C29.6 22.6 25.8 28.1 20 28.8C14.1 29.5 8.8 25.4 8 19.6C7.2 13.8 12.6 7 18.2 7.2Z"
          stroke="#18181B"
          strokeWidth="1.05"
          strokeOpacity="0.82"
        />
        {/* Inner contour */}
        <path
          d="M18.2 11.5C21.8 11.7 24.7 14.3 25 18C25.3 21.6 22.7 24.7 19 25C15.2 25.3 12 22.6 11.8 18.8C11.6 15 14.6 11.3 18.2 11.5Z"
          stroke="#18181B"
          strokeWidth="1"
          strokeOpacity="0.65"
        />
        {/* Core topographic peak contour */}
        <path
          d="M18.2 15.4C19.9 15.5 21.2 16.7 21.3 18.4C21.4 20 20.1 21.4 18.5 21.5C16.8 21.6 15.4 20.3 15.4 18.6C15.4 16.9 16.5 15.3 18.2 15.4Z"
          stroke="#18181B"
          strokeWidth="0.95"
        />
        {/* Subtle thermal datum point */}
        <circle cx="18.3" cy="18.4" r="1.4" fill="#C93B2B" />
      </svg>

      <div className="flex flex-col leading-none">
        <span
          className={`font-display font-bold tracking-[0.04em] text-[#18181B] uppercase ${
            compact ? "text-[11.5px]" : "text-[13.5px]"
          }`}
        >
          VIGÍA
        </span>
        <span
          className={`font-display mt-0.5 font-medium tracking-[0.09em] text-[#52525B] uppercase ${
            compact ? "text-[8.5px]" : "text-[9.5px]"
          }`}
        >
          ARAUCANÍA
        </span>
      </div>
    </div>
  );
}
