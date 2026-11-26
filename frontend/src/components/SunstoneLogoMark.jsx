import React from "react";

export default function SunstoneLogoMark({ sizeClass = "w-10 h-10" }) {
  return (
    <div
      className={`${sizeClass} rounded-xl bg-[#F7F7F7] flex items-center justify-center p-2 shadow-sm shrink-0`}
    >
      <svg
        viewBox="0 0 100 100"
        className="w-full h-full"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="Sunstone Logo"
      >
        <rect x="35" y="18" width="58" height="32" fill="#1B2D5B" />
        <rect x="7" y="50" width="58" height="32" fill="#1B2D5B" />
      </svg>
    </div>
  );
}
