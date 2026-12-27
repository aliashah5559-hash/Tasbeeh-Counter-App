export function GeometricBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden opacity-[0.055]"
    >
      <svg
        className="h-full w-full text-[#0D7A4E]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern
            id="tasbeeh-lattice"
            width="84"
            height="84"
            patternUnits="userSpaceOnUse"
          >
            <g fill="none" stroke="currentColor" strokeWidth="1">
              <rect x="21" y="21" width="42" height="42" />
              <rect
                x="21"
                y="21"
                width="42"
                height="42"
                transform="rotate(45 42 42)"
              />
              <circle cx="42" cy="42" r="8" />
              <path d="M42 0v12M42 72v12M0 42h12M72 42h12" />
            </g>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#tasbeeh-lattice)" />
      </svg>
    </div>
  );
}
