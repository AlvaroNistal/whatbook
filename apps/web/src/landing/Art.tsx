import type { ReactNode } from "react";
import type { Language } from "@whatbook/shared";

/**
 * Drawn for this page: these are not real books. Each is a single word, so that it reads in either language.
 * Flat shapes in the brand's colours, on a 120 by 160 cover.
 */
interface Drawing { paper: string; ink: string; words: Record<Language, string>; at: [x: number, y: number, size: number]; anchor?: "start" | "middle" | "end"; art: ReactNode }

const C = { cream: "#f7f4ed", green: "#354c42", night: "#22352d", sage: "#a6b8a3", mist: "#cdd8c8", rust: "#d98764", brick: "#b4603f", butter: "#ebd99c", ink: "#303832" };

const pine = (x: number, y: number, h: number, fill: string) => (
  <g key={`${x} ${y}`} fill={fill}>
    <path d={`M${x} ${y - h}q${h * 0.1} ${h * 0.3} ${h * 0.24} ${h * 0.45}h${-h * 0.48}q${h * 0.14} ${-h * 0.15} ${h * 0.24} ${-h * 0.45}z`} />
    <path d={`M${x} ${y - h * 0.72}q${h * 0.14} ${h * 0.36} ${h * 0.33} ${h * 0.58}h${-h * 0.66}q${h * 0.19} ${-h * 0.22} ${h * 0.33} ${-h * 0.58}z`} />
    <path d={`M${x - h * 0.035} ${y - h * 0.16}h${h * 0.07}v${h * 0.16}h${-h * 0.07}z`} />
  </g>
);

export const DRAWINGS = {
  moon: {
    paper: C.night, ink: C.butter, words: { es: "Luna", en: "Moon" }, at: [11, 32, 27],
    art: (
      <>
        <circle cx="70" cy="80" r="37" fill="#2d443a" />
        <path d="M84 47a35 35 0 1 0 17 45a28 28 0 1 1-17-45z" fill={C.butter} />
        {[[22, 52, 1.5], [104, 40, 1.2], [15, 88, 1.1], [30, 72, 1], [96, 22, 1.7], [109, 70, 1], [80, 78, 1.3], [90, 66, 0.9]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill={C.cream} />)}
        <path d="M0 131q28-19 62-8t58-9v46H0z" fill={C.green} />
        <path d="M0 146q36-15 70-5t50-6v25H0z" fill={C.sage} />
        {pine(16, 137, 21, C.night)}{pine(27, 134, 14, C.night)}
        <path d="M82 119l10-9 10 9v14H82z" fill={C.rust} />
        <path d="M79.500 120.500L92 108.500l12.500 12z" fill={C.brick} />
        <path d="M89.500 122h5v6h-5z" fill={C.butter} />
      </>
    ),
  },
  whale: {
    paper: C.mist, ink: C.green, words: { es: "Ballena", en: "Whale" }, at: [60, 33, 26], anchor: "middle",
    art: (
      <>
        <circle cx="94" cy="56" r="10" fill={C.rust} />
        <path d="M0 80q10-6 20 0t20 0 20 0 20 0 20 0 20 0v80H0z" fill={C.sage} />
        <path d="M12 101c0-24 19-35 43-34 25 1 39 16 44 31 3 8 8 9 12 3-1 15-9 22-20 22-8 10-23 14-41 13-25-1-38-14-38-35z" fill={C.green} />
        <path d="M98 101c-1-11 1-19 10-25 1 6 3 8 9 8-1 9-6 15-15 18z" fill={C.green} />
        <path d="M13 107c10 6 26 8 45 3-2 14-6 21-12 26-20-2-32-12-33-29z" fill={C.cream} />
        <g stroke={C.sage} strokeWidth="1.300" fill="none" strokeLinecap="round"><path d="M22 113q1 9 8 15M31 115q0 9 6 18M40 115q-1 10 3 18M49 113q-2 10 0 17" /></g>
        <circle cx="31" cy="97" r="2.400" fill={C.cream} />
        <path d="M59 116q4 11 14 12 1-9-5-15z" fill={C.night} />
        <g stroke={C.green} strokeWidth="2.600" fill="none" strokeLinecap="round"><path d="M50 62V52M50 53q-1-8-9-7M50 53q1-8 9-7" /></g>
        <path d="M0 142q10-6 20 0t20 0 20 0 20 0 20 0 20 0v18H0z" fill="#8fa58d" />
      </>
    ),
  },
  fox: {
    paper: C.butter, ink: C.ink, words: { es: "Zorro", en: "Fox" }, at: [11, 33, 28],
    art: (
      <>
        <path d="M0 126q40-14 120-4v38H0z" fill="#dcc77f" />
        {pine(101, 128, 62, "#c9b56c")}{pine(114, 132, 44, "#c0ab61")}
        <path d="M70 143c30 5 45-12 40-32-3-12-15-15-20-6 5 13-6 24-26 26z" fill={C.brick} />
        <path d="M110 111c-3-12-15-15-20-6 1 3 1 6 0 9 7 3 14 2 20-3z" fill={C.cream} />
        <path d="M34 146c-2-26 4-46 21-53 17 8 27 27 25 53z" fill={C.rust} />
        <path d="M45 146c-3-16 1-30 10-37 9 7 13 21 10 37z" fill={C.cream} />
        <path d="M27 56l15 9q12-4 25 0l15-9c3 14 1 25-4 32-6 9-15 16-23 20-9-4-18-11-24-20-5-7-7-18-4-32z" fill={C.rust} />
        <path d="M29 82c10-1 20 4 26 14 5-10 16-15 26-14-6 11-16 21-26 26-10-5-20-15-26-26z" fill={C.cream} />
        <path d="M31 62l8 5q-5 3-7 8-1-6-1-13zM78 62l-8 5q5 3 7 8 1-6 1-13z" fill={C.ink} />
        <path d="M50 101h10q-1 6-5 7-4-1-5-7z" fill={C.ink} />
        <g stroke={C.ink} strokeWidth="1.900" fill="none" strokeLinecap="round"><path d="M40 82q3 3 6 0M64 82q3 3 6 0" /></g>
        <path d="M36 146q0-7 9-7t9 7zM56 146q0-7 9-7t9 7z" fill={C.ink} />
      </>
    ),
  },
  bear: {
    paper: C.rust, ink: C.night, words: { es: "Oso", en: "Bear" }, at: [60, 36, 32], anchor: "middle",
    art: (
      <>
        <circle cx="60" cy="100" r="52" fill="#e39c7c" />
        <g fill={C.night}><circle cx="30" cy="85" r="12" /><circle cx="90" cy="85" r="12" /><path d="M12 160c-3-55 16-84 48-84s51 29 48 84z" /></g>
        <g fill={C.brick}><circle cx="30" cy="85" r="5.500" /><circle cx="90" cy="85" r="5.500" /></g>
        <ellipse cx="60" cy="124" rx="19" ry="15" fill={C.butter} />
        <path d="M52 116h16q-1 8-8 9-7-1-8-9z" fill={C.night} />
        <path d="M60 124v5q-5 5-9 1M60 129q5 5 9 1" stroke={C.night} strokeWidth="1.800" fill="none" strokeLinecap="round" />
        <circle cx="42" cy="106" r="2.700" fill={C.cream} /><circle cx="78" cy="106" r="2.700" fill={C.cream} />
        <path d="M50 77c-1-10 6-16 14-14 5 1 7 4 8 7l6 2-6 2c-2 5-6 7-11 7-5 0-9-1-11-4l-8 1z" fill={C.cream} />
        <path d="M54 73q6 5 11-1-5-5-11 1z" fill={C.sage} /><circle cx="67" cy="68" r="1.300" fill={C.night} />
      </>
    ),
  },
  forest: {
    paper: C.sage, ink: C.night, words: { es: "Bosque", en: "Forest" }, at: [60, 32, 26], anchor: "middle",
    art: (
      <>
        <circle cx="60" cy="86" r="30" fill={C.butter} />
        {[[8, 126, 62], [32, 122, 48], [89, 122, 52], [113, 128, 66]].map(([x, y, h]) => pine(x, y, h, "#7f9a83"))}
        <path d="M0 118q60-12 120 0v42H0z" fill="#6c8971" />
        {[[19, 140, 72], [102, 142, 78]].map(([x, y, h]) => pine(x, y, h, C.green))}
        <path d="M46 160q4-18 12-26 4-6 2-15h4q4 9 0 17-6 10-2 24z" fill={C.butter} />
        <path d="M0 146q30-9 46 14H0zM120 144q-34-6-54 16h54z" fill={C.night} />
        <path d="M61 112c-5 0-7 6-8 18h16c-1-12-3-18-8-18z" fill={C.brick} /><circle cx="61" cy="111" r="4.700" fill={C.brick} /><circle cx="61" cy="112" r="2.500" fill={C.cream} />
      </>
    ),
  },
  rain: {
    paper: C.cream, ink: C.brick, words: { es: "Lluvia", en: "Rain" }, at: [11, 31, 27],
    art: (
      <>
        <g stroke={C.sage} strokeWidth="2.400" strokeLinecap="round">{[[18, 48], [40, 44], [66, 48], [92, 42], [109, 56], [12, 76], [108, 86], [10, 106], [112, 114], [99, 24]].map(([x, y]) => <path key={`${x} ${y}`} d={`M${x} ${y}l-3 10`} />)}</g>
        <path d="M0 144q50-7 120 0v16H0z" fill={C.sage} />
        <ellipse cx="62" cy="148" rx="36" ry="4.500" fill={C.mist} />
        <path d="M60 66v62q0 7 6 7t6-6" stroke={C.ink} strokeWidth="2.600" fill="none" strokeLinecap="round" />
        <path d="M16 100c0-25 19-40 44-40s44 15 44 40q-7-8-14.700 0-7-8-14.600 0-7-8-14.700 0-7-8-14.700 0-7-8-14.600 0-7-8-14.700 0z" fill={C.rust} />
        <path d="M45.300 100c0-20 5-34 14.700-40 9.700 6 14.700 20 14.700 40q-7-8-14.700 0-7-8-14.700 0z" fill={C.brick} />
        <path d="M41 147v-17c0-7 3-11 8-11s8 4 8 11v17z" fill={C.butter} /><circle cx="49" cy="113" r="6.500" fill={C.cream} stroke={C.ink} strokeWidth="1.200" />
        <path d="M42.500 112c0-9 13-9 13 0z" fill={C.green} /><path d="M41 142h7v6h-9q0-4 2-6zM51 142h6v6h-8q0-4 2-6z" fill={C.green} />
      </>
    ),
  },
} satisfies Record<string, Drawing>;
export type DrawingName = keyof typeof DRAWINGS;

/** Without a language, only the picture. */
export function Drawing({ of, lang }: { of: DrawingName; lang?: Language }) {
  const { paper, ink, words, at: [x, y, size], art, ...rest }: Drawing = DRAWINGS[of];
  return (
    <svg className="drawing" viewBox="0 0 120 160" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <path d="M0 0h120v160H0z" fill={paper} />
      {art}
      {lang && <text x={x} y={y} fontSize={size} fill={ink} textAnchor={rest.anchor ?? "start"} lang={lang}>{words[lang]}</text>}
    </svg>
  );
}

/** An open book whose story has come out of it. */
export function OpenBook() {
  return (
    <svg className="open-book" viewBox="0 0 640 520" aria-hidden="true">
      <circle cx="330" cy="215" r="190" fill="#2d443a" />
      <path d="M392 62a92 92 0 1 0 48 120 74 74 0 1 1-48-120z" fill={C.butter} />
      {[[120, 130, 4], [178, 66, 3], [92, 236, 3], [520, 96, 4], [566, 190, 3], [470, 44, 2.500], [540, 268, 3], [232, 30, 2.500], [398, 128, 3], [150, 196, 2.500]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill={C.cream} />)}
      {pine(148, 402, 176, "#5d7a66")}{pine(500, 404, 190, "#5d7a66")}{pine(204, 412, 126, C.sage)}{pine(448, 414, 112, C.sage)}{pine(556, 414, 116, C.sage)}
      <path d="M262 318l62-54 62 54v98H262z" fill={C.rust} /><path d="M246 326l78-70 78 70z" fill={C.brick} /><path d="M364 262h16v40l-16-14z" fill={C.brick} />
      <path d="M308 416v-44q0-17 16-17t16 17v44z" fill={C.butter} /><path d="M278 336h20v20h-20zM350 336h20v20h-20z" fill={C.butter} />
      <path d="M380 256q-6-13 5-20t2-20" stroke={C.mist} strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M320 440c-60-42-160-50-268-32v72c108-18 208-8 268 30 60-38 160-48 268-30v-72c-108-18-208-10-268 32z" fill={C.brick} />
      <path d="M320 432c-56-40-150-48-252-32v66c102-14 196-6 252 32z" fill={C.cream} /><path d="M320 432c56-40 150-48 252-32v66c-102-14-196-6-252 32z" fill="#ece6d8" />
      <g stroke={C.sage} strokeWidth="4" strokeLinecap="round" fill="none"><path d="M100 420q90-8 166 22M100 438q72-6 130 12M540 420q-90-8-166 22M540 438q-90-6-150 14" /></g>
    </svg>
  );
}
