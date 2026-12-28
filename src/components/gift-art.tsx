const art: Record<string, React.ReactNode> = {
  rose: <><path d="M20 38V22" stroke="#3FA36B" strokeWidth="3" /><path d="M20 32q8-2 9-8-8 0-9 8z" fill="#3FA36B" /><circle cx="20" cy="14" r="10" fill="#FF6B5A" /><path d="M14 13q6-7 12 0-2 8-6 8t-6-8z" fill="#C93E3A" /></>,
  coffee: <><path d="M10 12h20l-3 26H13z" fill="#B9773F" /><path d="M10 12h20l-1 8H11z" fill="#F4E3C8" /><path d="M24 12l4-9" stroke="#7FB5FF" strokeWidth="3" strokeLinecap="round" /></>,
  mango: <><path d="M8 26C6 14 18 6 28 10c8 4 6 20-4 25-7 3-15-1-16-9z" fill="#FFB627" /><path d="M27 10q2-6 9-6-1 8-9 6z" fill="#3FA36B" /></>,
  balloon: <><ellipse cx="20" cy="16" rx="12" ry="14" fill="#7FB5FF" /><path d="M20 30q-4 5 0 9" stroke="#fff" strokeWidth="2" fill="none" /><ellipse cx="16" cy="11" rx="3" ry="4" fill="#fff" opacity=".6" /></>,
  mic: <><circle cx="25" cy="13" r="9" fill="#FFB627" /><path d="M18 18L6 35l3 2 14-14z" fill="#D9822B" /></>,
  crown: <><path d="M5 32V13l8 8 7-14 7 14 8-8v19z" fill="#FFB627" /><circle cx="20" cy="26" r="3" fill="#FF6B5A" /></>,
  tuktuk: <><path d="M5 28V14q0-4 4-4h17l9 11v7z" fill="#5B8DEF" /><path d="M11 14h9v7h-9zM24 14l6 7h-6z" fill="#F0EDE6" /><circle cx="12" cy="30" r="5" fill="#0F0A16" /><circle cx="29" cy="30" r="5" fill="#0F0A16" /></>,
  rocket: <><path d="M20 2q10 10 7 24H13Q10 12 20 2z" fill="#F0EDE6" /><path d="M13 18l-6 11 6-2zM27 18l6 11-6-2z" fill="#FF6B5A" /><circle cx="20" cy="14" r="4" fill="#5B8DEF" /><path d="M16 28h8l-4 10z" fill="#FFB627" /></>,
};

export function GiftArt({ id, size = 40 }: { id: string; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 40 40">{art[id]}</svg>;
}
