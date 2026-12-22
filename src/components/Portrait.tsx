/** 연우의 초상 우표. 직접 그린 SVG라 외부 이미지 요청이 없다. */
export function Portrait({ className }: { className: string }) {
  return (
    <span className={`stamp block shrink-0 ${className}`} aria-hidden>
      <svg viewBox="0 0 120 140" className="block size-full">
        <rect width="120" height="140" fill="#2c3679" />
        <circle cx="97" cy="24" r="11" fill="#f9e59a" />
        <circle cx="92" cy="21" r="10" fill="#2c3679" />
        <path d="M0 92h120v48H0z" fill="#1d2452" />
        <path d="M29 100C22 58 34 34 60 34s38 24 31 66c-14 8-48 8-62 0z" fill="#2a1f1e" />
        <path d="M51 86h18v22H51z" fill="#e3ae8e" />
        <path d="M14 140c2-26 24-36 46-36s44 10 46 36z" fill="#f2cf5b" />
        <path d="m60 116-14-12 6-4 8 6 8-6 6 4z" fill="#fffbeb" />
        <path d="m60 112-5 6 5 16 5-16z" fill="#d92534" />
        <ellipse cx="60" cy="71" rx="23" ry="25" fill="#f5cfb2" />
        <path d="M36 70c0-22 10-28 24-28s24 6 24 28c-5-9-12-13-20-12-10 1-20 2-28 12z" fill="#2a1f1e" />
        <path d="M33 47c0-18 12-25 27-25s27 7 27 25z" fill="#d92534" />
        <path d="M30 46h60c-2 8-14 10-30 10s-28-2-30-10z" fill="#b51c29" />
        <path d="M52 30h16v11H52z" fill="#fffbeb" />
        <path d="m52 30 8 6 8-6" fill="none" stroke="#b51c29" strokeWidth="1.6" />
        <ellipse cx="51" cy="73" rx="2.4" ry="3.4" fill="#2a1f1e" />
        <ellipse cx="69" cy="73" rx="2.4" ry="3.4" fill="#2a1f1e" />
        <ellipse cx="45" cy="81" rx="4" ry="2.4" fill="#eda98c" />
        <ellipse cx="75" cy="81" rx="4" ry="2.4" fill="#eda98c" />
        <path d="M55 84c3 3 7 3 10 0" fill="none" stroke="#9c4a3c" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </span>
  );
}
