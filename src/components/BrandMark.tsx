import React from 'react';

interface BrandMarkProps {
  logoDataUrl?: string;
  companyName?: string;
  sizeClass?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  logoDataUrl,
  companyName = 'Lakshay Visuals',
  sizeClass = 'w-10 h-10',
}) => {
  if (logoDataUrl) {
    return (
      <img
        src={logoDataUrl}
        alt={`${companyName} logo`}
        referrerPolicy="no-referrer"
        className={`${sizeClass} object-contain rounded-lg border border-slate-200 bg-white shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
        <path
          d="M7 7V25H16"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M15 7L20.5 23L26 7"
          stroke="#60A5FA"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};
