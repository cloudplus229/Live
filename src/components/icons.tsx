const paths = {
  eye: <><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" /><circle cx="12" cy="12" r="2.6" /></>,
  gift: <path d="M4 11h16v9H4zM3 7.5h18V11H3zM12 7.5V20M12 7.5C9 7.5 7 6.5 7 5s3.5-2 5 2.5C13.5 3 17 3.5 17 5s-2 2.5-5 2.5z" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  camera: <><rect x="2.5" y="6" width="13" height="12" rx="3" /><path d="M15.5 10.5l6-3v9l-6-3z" /></>,
  send: <path d="M12 20V5M5.5 11.5L12 5l6.5 6.5" />,
  home: <path d="M4 11l8-7 8 7v9h-5.5v-5.5h-5V20H4z" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5c.8-4 3.700-6 7.500-6s6.700 2 7.500 6" /></>,
  coin: <><circle cx="12" cy="12" r="9" /><path d="M12 7.500v9M9 10h4.500a1.700 1.700 0 0 1 0 3.500H9.500" /></>,
  diamond: <path d="M7 4.500h10l4 5-9 10.500L3 9.500zM3 9.500h18" />,
  bell: <path d="M6 16.5V11a6 6 0 0 1 12 0v5.500l1.500 2h-15zM10 21h4M12 5V3" />,
  search: <><circle cx="10.500" cy="10.500" r="6.500" /><path d="M15.500 15.500L21 21" /></>,
  trophy: <path d="M7.500 4h9v6a4.500 4.500 0 0 1-9 0zM7.500 5.500H4c0 3.500 1 5 3.700 5M16.500 5.500H20c0 3.500-1 5-3.700 5M12 14.500V20M8 20h8" />,
  medal: <><circle cx="12" cy="15" r="5.500" /><path d="M9 10L6 3h12l-3 7M12 13v4" /></>,
  image: <><rect x="3" y="5" width="18" height="14" rx="2.500" /><path d="M3 16l5-5 4 4 3-3 6 6M15.500 9h.01" /></>,
  share: <path d="M13 5l7 6.500-7 6.500v-4c-5 0-8 1.500-10 4.500 .6-5.500 4-9 10-9.500z" />,
  back: <path d="M19 12H5M11 6l-6 6 6 6" />,
  next: <path d="M9 6l6 6-6 6" />,
  edit: <path d="M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19z" />,
  chart: <path d="M4 20h16M7 16v-5M12 16V5M17 16V9" />,
  log: <path d="M6 3.500h12v17H6zM9.500 8.500h5M9.500 12h5M9.500 15.500h3" />,
  up: <path d="M6 15l6-6 6 6" />,
  down: <path d="M6 9l6 6 6-6" />,
  flip: <path d="M4 9a8 8 0 0 1 14-3l2 2M20 4v4h-4M20 15a8 8 0 0 1-14 3l-2-2M4 20v-4h4" />,
};

export function Icon({ name, size = 22 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}
