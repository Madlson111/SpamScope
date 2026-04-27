import type { Platform } from '../types';

interface PlatformIconProps {
  platform: Platform;
  size?: number;
  className?: string;
}

function YouTubeIcon({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
      <path
        d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.546 12 3.546 12 3.546s-7.505 0-9.377.504A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.504 9.376.504 9.376.504s7.505 0 9.377-.504a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814z"
        fill="#FF0000"
      />
      <path d="M9.545 15.568V8.432L15.818 12l-6.273 3.568z" fill="white" />
    </svg>
  );
}

function InstagramIcon({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
      <defs>
        <linearGradient id="ig-grad" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FD5" />
          <stop offset="50%" stopColor="#FF543E" />
          <stop offset="100%" stopColor="#C837AB" />
        </linearGradient>
      </defs>
      <rect width="24" height="24" rx="6" fill="url(#ig-grad)" />
      <circle cx="12" cy="12" r="4.5" stroke="white" strokeWidth="1.8" fill="none" />
      <circle cx="17.5" cy="6.5" r="1.2" fill="white" />
      <rect x="2.5" y="2.5" width="19" height="19" rx="5" stroke="white" strokeWidth="1.8" fill="none" />
    </svg>
  );
}

function TikTokIcon({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className}>
      <rect width="24" height="24" rx="6" fill="#010101" />
      <path
        d="M17.07 8.77A4.14 4.14 0 0 1 14.76 8V7h-2.65v9.3a2.1 2.1 0 0 1-2.1 1.87 2.1 2.1 0 0 1-2.1-2.1A2.1 2.1 0 0 1 10 14a2 2 0 0 1 .63.1v-2.7a4.74 4.74 0 0 0-.63-.05 4.78 4.78 0 0 0-4.78 4.78A4.78 4.78 0 0 0 10 20.9a4.78 4.78 0 0 0 4.78-4.78v-4.8a6.77 6.77 0 0 0 3.96 1.27V9.95a4.13 4.13 0 0 1-1.67-.58V8.77z"
        fill="#25F4EE"
      />
      <path
        d="M16.07 7.77A4.14 4.14 0 0 1 13.76 7V6h-2.65v9.3a2.1 2.1 0 0 1-2.1 1.87 2.1 2.1 0 0 1-2.1-2.1A2.1 2.1 0 0 1 9 12.97a2 2 0 0 1 .63.1v-2.7A4.74 4.74 0 0 0 9 10.33a4.78 4.78 0 0 0-4.78 4.78A4.78 4.78 0 0 0 9 19.9a4.78 4.78 0 0 0 4.78-4.78v-4.8a6.77 6.77 0 0 0 3.96 1.27V8.95a4.13 4.13 0 0 1-1.67-.58V7.77z"
        fill="#FE2C55"
      />
      <path
        d="M15.07 8.77A4.14 4.14 0 0 1 12.76 8V7h-2.65v9.3a2.1 2.1 0 0 1-2.1 1.87 2.1 2.1 0 0 1-2.1-2.1A2.1 2.1 0 0 1 8 14a2 2 0 0 1 .63.1v-2.7a4.74 4.74 0 0 0-.63-.05 4.78 4.78 0 0 0-4.78 4.78A4.78 4.78 0 0 0 8 20.9a4.78 4.78 0 0 0 4.78-4.78v-4.8a6.77 6.77 0 0 0 3.96 1.27V9.95a4.13 4.13 0 0 1-1.67-.58V8.77z"
        fill="white"
      />
    </svg>
  );
}

function XIcon({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className}>
      <rect width="24" height="24" rx="6" className="fill-txt-primary" />
      <path
        d="M16.99 5.5h2.35l-5.15 5.88L20 18.5h-4.74l-3.72-4.86-4.25 4.86H4.94l5.5-6.29L4.67 5.5h4.86l3.36 4.44 3.88-4.44h.22zm-.83 11.69h1.3L8.55 6.83H7.15l9.01 10.36z"
        className="fill-bg-primary"
      />
    </svg>
  );
}

function LinkIcon({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}

export function PlatformIcon({ platform, size = 16, className }: PlatformIconProps) {
  switch (platform) {
    case 'youtube':
      return <YouTubeIcon size={size} className={className} />;
    case 'instagram':
      return <InstagramIcon size={size} className={className} />;
    case 'tiktok':
      return <TikTokIcon size={size} className={className} />;
    case 'x':
      return <XIcon size={size} className={className} />;
    default:
      return <LinkIcon size={size} className={className} />;
  }
}
