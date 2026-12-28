/** The five AI builders, drawn for this project. Same characters as in our plan. */
const I = "#2b1436";
const LOOKS: Record<string, { shirt: string; skin: string; hair: React.ReactNode; back?: React.ReactNode; extra?: React.ReactNode }> = {
  freelancer: { shirt: "#ffb52e", skin: "#c98a5e", hair: <g fill={I}><circle cx="48" cy="52" r="15" /><circle cx="56" cy="34" r="16" /><circle cx="78" cy="25" r="17" /><circle cx="99" cy="30" r="16" /><circle cx="112" cy="47" r="15" /><circle cx="82" cy="43" r="12" /></g> },
  shop: { shirt: "#c01b51", skin: "#e3ad82", back: <path d="M36 70C30 26 60 20 80 20s50 10 44 54l6 62c-18 10-32 4-50 4s-36 6-50-4z" fill={I} />, hair: <path d="M44 68c4-26 20-35 38-35 20 0 32 15 34 35-14-4-24-12-30-23-10 13-24 21-42 23z" fill={I} /> },
  designer: { shirt: "#a5dcc6", skin: "#8f5b3a", back: <circle cx="80" cy="16" r="17" fill={I} />, hair: <path d="M43 76c-5-38 15-48 37-48 24 0 42 12 37 48-7-20-19-28-37-28s-30 8-37 28z" fill={I} /> },
  agency: { shirt: "#fff", skin: "#d79a6c", hair: <><path d="M46 82c0 46 68 46 68 0-10 16-22 10-34 10s-24 6-34-10z" fill={I} /><path d="M39 64C30 20 62 6 82 6c28 0 48 18 39 58-15-16-29-23-41-23-14 0-28 7-41 23z" fill="#c01b51" stroke={I} strokeWidth="5" /></> },
  engineer: { shirt: "#7a6bc0", skin: "#a86f48", hair: <path d="M42 74C36 30 60 20 84 21c30 1 42 23 34 53-6-14-12-22-24-26-18 8-38 6-52 26z" fill={I} />, extra: <g fill="none" stroke={I} strokeWidth="4"><circle cx="66" cy="78" r="12" /><circle cx="95" cy="78" r="12" /><path d="M78 78h5" /></g> },
};
export function BuilderFace({ id, size = 44 }: { id: string; size?: number }) {
  const l = LOOKS[id];
  return (
    <svg width={size} height={size * 1.2} viewBox="-2 -6 164 206" aria-hidden="true" className="shrink-0">
      {l.back}
      <path d="M8 200c0-42 32-60 72-60s72 18 72 60z" fill={l.shirt} stroke={I} strokeWidth="5" strokeLinejoin="round" />
      <path d="M66 108v32c4 14 24 14 28 0v-32" fill={l.skin} stroke={I} strokeWidth="5" />
      <ellipse cx="80" cy="76" rx="37" ry="42" fill={l.skin} stroke={I} strokeWidth="5" />
      <circle cx="67" cy="78" r="4.5" fill={I} /><circle cx="94" cy="78" r="4.5" fill={I} />
      {l.hair}{l.extra}
      <path d="M69 97q12 10 23 0" fill="none" stroke={id === "agency" ? "#fff" : I} strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}
