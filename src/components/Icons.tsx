import React from 'react';

interface IconProps {
  className?: string;
}

export const SoundIcon: React.FC<IconProps & { muted: boolean }> = ({
  muted,
  className = 'w-5 h-5',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.25"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M5.5 9.5H8.5L13 6V18L8.5 14.5H5.5V9.5Z" />
    {muted ? (
      <path d="M16.5 9.5L20.5 14.5M20.5 9.5L16.5 14.5" />
    ) : (
      <>
        <path d="M16.2 9.4C17.3 10.7 17.3 13.3 16.2 14.6" />
        <path d="M18.8 7.3C21 9.8 21 14.2 18.8 16.7" />
      </>
    )}
  </svg>
);

export const TiltIcon: React.FC<IconProps & { active: boolean }> = ({
  active,
  className = 'w-5 h-5',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.25"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="7.5" />
    <path d="M4.5 12H7.5M16.5 12H19.5" />
    <circle
      cx="12"
      cy="12"
      r="1.8"
      fill={active ? 'currentColor' : 'none'}
    />
  </svg>
);

export const ScatterIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.25"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M4 9.5C7 9.5 8.5 7.5 11.5 7.5C13.4 7.5 14.8 8.6 14.8 10C14.8 11.4 13.5 12.2 12 12.2H4" />
    <path d="M6 15.5H16.5C18.4 15.5 19.8 14.3 19.8 12.8C19.8 11.4 18.7 10.4 17.3 10.4" />
    <path d="M9.5 18.5H13.5" />
  </svg>
);

export const CaptureIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.25"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M4.5 8.5V6.2C4.5 5.26 5.26 4.5 6.2 4.5H8.5" />
    <path d="M15.5 4.5H17.8C18.74 4.5 19.5 5.26 19.5 6.2V8.5" />
    <path d="M19.5 15.5V17.8C19.5 18.74 18.74 19.5 17.8 19.5H15.5" />
    <path d="M8.5 19.5H6.2C5.26 19.5 4.5 18.74 4.5 17.8V15.5" />
    <circle cx="12" cy="12" r="2.75" />
  </svg>
);

export const DownloadIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.35"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M12 4.5V15.5" />
    <path d="M8 11.5L12 15.5L16 11.5" />
    <path d="M5.5 18.5H18.5" />
  </svg>
);

export const CloseIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.25"
    strokeLinecap="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M6.5 6.5L17.5 17.5M17.5 6.5L6.5 17.5" />
  </svg>
);
