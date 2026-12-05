import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

/** Ultra-fine 1.25px geometric architectural icon set for Dig */

export function SearchReticleIcon({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <circle cx="7" cy="7" r="4.75" stroke="currentColor" strokeWidth="1.2" />
      <path d="M10.6 10.6L14 14" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function CloseHairlineIcon({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <path
        d="M3.5 3.5L12.5 12.5M12.5 3.5L3.5 12.5"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function FolioStackIcon({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <rect x="2.5" y="2.5" width="8.5" height="11" rx="1.2" stroke="currentColor" strokeWidth="1.15" />
      <path
        d="M13.5 4.5V12.8C13.5 13.46 12.96 14 12.3 14H5.2"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      <path d="M5 6H8.5M5 8.5H8.5" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  );
}

export function AudioWaveIcon({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <path
        d="M2.5 6.5V9.5M5.5 4V12M8.5 2.5V13.5M11.5 5V11M14 7V9"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PlusHairlineIcon({ className = 'w-3.5 h-3.5', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <path d="M8 3V13M3 8H13" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function CheckHairlineIcon({ className = 'w-3.5 h-3.5', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <path
        d="M3 8.4L6.4 11.8L13 4.5"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ExportArrowIcon({ className = 'w-3.5 h-3.5', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <path
        d="M8 2.5V10.5M5 7.5L8 10.5L11 7.5M3 13H13"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TrashHairlineIcon({ className = 'w-3.5 h-3.5', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <path
        d="M3 4.5H13M6 4.5V3.2C6 2.81 6.31 2.5 6.7 2.5H9.3C9.69 2.5 10 2.81 10 3.2V4.5M4.5 4.5L5.1 12.8C5.15 13.47 5.71 14 6.38 14H9.62C10.29 14 10.85 13.47 10.9 12.8L11.5 4.5"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PlayTriangleIcon({ className = 'w-3.5 h-3.5', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <path
        d="M5 3.4L12.5 8L5 12.6V3.4Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
        fill="currentColor"
        fillOpacity="0.18"
      />
    </svg>
  );
}

export function PauseBarsIcon({ className = 'w-3.5 h-3.5', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <path d="M5.5 3.5V12.5M10.5 3.5V12.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function SkipPrevIcon({ className = 'w-3.5 h-3.5', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <path d="M4 3.5V12.5M12 3.8L6.2 8L12 12.2V3.8Z" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SkipNextIcon({ className = 'w-3.5 h-3.5', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <path d="M12 3.5V12.5M4 3.8L9.8 8L4 12.2V3.8Z" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function StopSquareIcon({ className = 'w-3.5 h-3.5', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <rect x="4" y="4" width="8" height="8" rx="1" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

export function CopyHairlineIcon({ className = 'w-3.5 h-3.5', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.2" stroke="currentColor" strokeWidth="1.15" />
      <path d="M10.5 5.5V3.7C10.5 3.04 9.96 2.5 9.3 2.5H3.7C3.04 2.5 2.5 3.04 2.5 3.7V9.3C2.5 9.96 3.04 10.5 3.7 10.5H5.5" stroke="currentColor" strokeWidth="1.15" />
    </svg>
  );
}

export function RefreshHairlineIcon({ className = 'w-3.5 h-3.5', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <path d="M12.8 8A4.8 4.8 0 1 1 11.4 4.6M12.8 2.8V5.2H10.4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ChevronDownIcon({ className = 'w-3 h-3', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <path d="M4 6.2L8 10.2L12 6.2" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Delicate geometric astrolabe/drift mark for random archive wandering */
export function DriftCompassIcon({ className = 'w-3.5 h-3.5', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="1.15" />
      <path
        d="M8 3.6L9.1 6.9L12.4 8L9.1 9.1L8 12.4L6.9 9.1L3.6 8L6.9 6.9L8 3.6Z"
        stroke="currentColor"
        strokeWidth="1.05"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Minimal 1.2px hairline die icon for Random discovery */
export function DieHairlineIcon({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <rect x="2.5" y="2.5" width="11" height="11" rx="2.2" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="5.5" cy="5.5" r="0.9" fill="currentColor" />
      <circle cx="8" cy="8" r="0.9" fill="currentColor" />
      <circle cx="10.5" cy="10.5" r="0.9" fill="currentColor" />
    </svg>
  );
}

/** Minimal geometric precision sliders icon for Settings */
export function SettingsHairlineIcon({ className = 'w-4 h-4', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <path d="M2.5 4.5H13.5M2.5 8H13.5M2.5 11.5H13.5" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" />
      <circle cx="5.5" cy="4.5" r="1.4" fill="#18223d" stroke="currentColor" strokeWidth="1.15" />
      <circle cx="10.5" cy="8" r="1.4" fill="#18223d" stroke="currentColor" strokeWidth="1.15" />
      <circle cx="6.8" cy="11.5" r="1.4" fill="#18223d" stroke="currentColor" strokeWidth="1.15" />
    </svg>
  );
}
