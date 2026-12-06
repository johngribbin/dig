import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

/** Ultra-fine 1.2px geometric architectural icon set for Dig */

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

export function ChevronDownIcon({ className = 'w-3 h-3', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <path d="M4 6.2L8 10.2L12 6.2" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function DieHairlineIcon({ className = 'w-5 h-5', ...props }: IconProps) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} {...props}>
      <rect x="2" y="2" width="12" height="12" rx="2.6" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="5.4" cy="5.4" r="1.05" fill="currentColor" />
      <circle cx="10.6" cy="5.4" r="1.05" fill="currentColor" />
      <circle cx="8" cy="8" r="1.05" fill="currentColor" />
      <circle cx="5.4" cy="10.6" r="1.05" fill="currentColor" />
      <circle cx="10.6" cy="10.6" r="1.05" fill="currentColor" />
    </svg>
  );
}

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
