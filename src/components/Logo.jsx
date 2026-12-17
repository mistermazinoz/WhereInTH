export default function Logo({ compact = false, dark = false }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-navy-900 shadow-sm ring-1 ring-sky-400/30">
        <svg
          className="h-5 w-5"
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            d="M32 10C21.507 10 13 18.507 13 29C13 42.6 32 55 32 55C32 55 51 42.6 51 29C51 18.507 42.493 10 32 10Z"
            stroke="#38BDF8"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <circle cx="32" cy="29" r="6.5" fill="#0EA5E9" />
          <circle
            cx="32"
            cy="29"
            r="12"
            stroke="#7DD3FC"
            strokeOpacity="0.45"
            strokeWidth="2"
            strokeDasharray="3 3"
          />
        </svg>
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span
            className={`text-lg font-bold tracking-tight ${
              dark ? 'text-white' : 'text-navy-900'
            }`}
          >
            WhereIn<span className="text-sky-500">TH</span>
          </span>
          <span
            className={`text-[10px] font-medium tracking-wider uppercase ${
              dark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            Visual Geolocation AI
          </span>
        </div>
      )}
    </div>
  );
}
