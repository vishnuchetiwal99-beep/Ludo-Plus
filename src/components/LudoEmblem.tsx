export function LudoEmblem({ className = '' }: { className?: string }) {
  return (
    <div className={`inline-flex items-center gap-3.5 ${className}`}>
      <svg
        width="56"
        height="56"
        viewBox="0 0 56 56"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 drop-shadow-[0_6px_14px_rgba(0,0,0,0.45)]"
      >
        <rect x="2" y="2" width="52" height="52" rx="13" fill="#0B4185" stroke="#F8D258" strokeWidth="3" />
        <rect x="7" y="7" width="42" height="42" rx="9" fill="#FFFFFF" />
        <polygon points="10,10 28,28 10,46" fill="#E5262B" />
        <polygon points="10,10 46,10 28,28" fill="#119E43" />
        <polygon points="46,10 46,46 28,28" fill="#F5CB18" />
        <polygon points="10,46 46,46 28,28" fill="#1880D2" />
        <circle cx="28" cy="28" r="10" fill="#0B4185" stroke="#FFE066" strokeWidth="2.4" />
        <path d="M28 23V33M23 28H33" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
      </svg>
      <div className="flex flex-col leading-none">
        <span className="font-display text-[clamp(2.4rem,4.6vw,3.5rem)] font-bold tracking-tight text-white [text-shadow:0_3px_10px_rgba(4,18,46,0.65)]">
          Ludo <span className="text-[#FFD74E]">Plus</span>
        </span>
      </div>
    </div>
  );
}
