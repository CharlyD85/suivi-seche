// Bonshommes animés (vue de côté) qui passent d'une pose clé à l'autre.
// Repris tel quel du tableau de suivi : le nom de l'exercice est reconnu par mots-clés.
type Pt = [number, number];
type Pose = Record<string, Pt>;

function P(o: Pose): Pose {
  const r = { ...o };
  if (!r.k2) r.k2 = [r.k1[0] - 2, r.k1[1]];
  if (!r.f2) r.f2 = [r.f1[0] - 2, r.f1[1]];
  if (!r.e2) r.e2 = [r.e1[0] - 2, r.e1[1]];
  if (!r.w2) r.w2 = [r.w1[0] - 2, r.w1[1]];
  return r;
}
function sh(o: Pose, dx: number, dy: number): Pose {
  const r: Pose = {};
  for (const j of Object.keys(o)) r[j] = [o[j][0] + dx, o[j][1] + dy];
  return r;
}
function mir(o: Pose): Pose {
  const r: Pose = {};
  for (const j of Object.keys(o)) r[j] = [120 - o[j][0], o[j][1]];
  return r;
}
const STAND: Pose = { h: [60, 14], n: [60, 22], p: [60, 44], k1: [61, 58], f1: [61, 72], k2: [59, 58], f2: [59, 72], e1: [61, 33], w1: [62, 44], e2: [59, 33], w2: [58, 44] };
const PU_UP: Pose = { h: [89, 46], n: [80, 50], p: [51, 61], k1: [36, 66], f1: [22, 71], e1: [80, 61], w1: [80, 72] };
const PU_DN: Pose = { h: [89, 60], n: [80, 64], p: [51, 68], k1: [36, 70], f1: [22, 72], e1: [70, 65], w1: [80, 72] };
const SQ_UP: Pose = { h: [60, 14], n: [60, 22], p: [60, 44], k1: [61, 58], f1: [60, 72], e1: [70, 23], w1: [81, 23] };
const SQ_DN: Pose = { h: [65, 30], n: [61, 38], p: [46, 56], k1: [64, 56], f1: [60, 72], e1: [71, 38], w1: [82, 38] };
const SK_ST: Pose = { h: [60, 14], n: [60, 22], p: [60, 44], k1: [56, 58], f1: [55, 72], k2: [64, 58], f2: [65, 72], e1: [52, 30], w1: [57, 36], e2: [68, 30], w2: [63, 36] };
const SK_L: Pose = { h: [48, 26], n: [50, 34], p: [50, 54], k1: [38, 58], f1: [36, 72], k2: [66, 62], f2: [80, 72], e1: [43, 40], w1: [48, 46], e2: [58, 40], w2: [53, 46] };
const CROUCH: Pose = { h: [74, 40], n: [67, 45], p: [52, 60], k1: [66, 58], f1: [58, 72], e1: [70, 60], w1: [72, 72] };
const ARMS_UP: Pose = { ...STAND, e1: [67, 11], w1: [74, 1], e2: [53, 11], w2: [46, 1] };

const PROPS: Record<string, string> = {
  chair: '<path class="prop" d="M26 26V72M26 50H46M44 50V72"/>',
  stool: '<path class="prop" d="M20 56H40M22 56V72M38 56V72"/>',
  table: '<path class="prop" d="M56 42H108M60 42V72M104 42V72"/>',
};

type Ex = { label: string; dur: number; frames: Pose[]; cue: string; prop?: string };
export const EX: Record<string, Ex> = {
  pushup: { label: "Pompe", dur: 2.4, frames: [PU_UP, PU_DN], cue: "Corps gainé en ligne droite des talons à la tête, mains sous les épaules. Descends la poitrine près du sol, coudes à 45°, puis repousse." },
  squat: { label: "Squat", dur: 2.6, frames: [SQ_UP, SQ_DN], cue: "Pieds largeur d'épaules. Pousse les fesses en arrière comme pour t'asseoir, talons au sol, dos droit, cuisses parallèles au sol, puis remonte." },
  jumpsquat: { label: "Squat sauté", dur: 1.3, frames: [SQ_DN, sh(ARMS_UP, 0, -8)], cue: "Descends en squat puis saute en poussant fort sur les jambes. Atterris en douceur sur l'avant du pied et enchaîne." },
  lunge: { label: "Fente arrière", dur: 2.6, frames: [STAND, { h: [58, 22], n: [58, 30], p: [57, 52], k1: [71, 56], f1: [72, 72], k2: [47, 68], f2: [33, 71], e1: [59, 41], w1: [60, 52], e2: [57, 41], w2: [56, 52] }], cue: "Fais un grand pas en arrière et descends le genou arrière près du sol. Le genou avant reste au-dessus de la cheville. Reviens en poussant sur la jambe avant." },
  bulgarian: { label: "Split squat bulgare", dur: 2.8, prop: "stool", frames: [{ h: [62, 14], n: [62, 22], p: [60, 44], k1: [63, 58], f1: [64, 72], k2: [46, 52], f2: [32, 56], e1: [61, 33], w1: [61, 44] }, { h: [60, 24], n: [60, 32], p: [55, 54], k1: [69, 57], f1: [66, 72], k2: [43, 67], f2: [32, 56], e1: [60, 43], w1: [60, 54] }], cue: "Pied arrière posé sur une chaise, pied avant à un grand pas devant. Descends verticalement jusqu'à ce que la cuisse avant soit parallèle au sol." },
  skater: { label: "Fente latérale / skater", dur: 2.6, frames: [SK_ST, SK_L, SK_ST, mir(SK_L)], cue: "Vue de face. Pas large sur le côté, fléchis une jambe en gardant l'autre tendue, fesses en arrière. Reviens au centre et change de côté." },
  bridge: { label: "Pont fessier", dur: 2.6, frames: [{ h: [20, 65], n: [28, 68], p: [52, 70], k1: [66, 56], f1: [74, 71], e1: [40, 71], w1: [50, 71] }, { h: [20, 65], n: [28, 68], p: [52, 57], k1: [68, 52], f1: [74, 71], e1: [40, 71], w1: [50, 71] }], cue: "Sur le dos, genoux pliés, pieds à plat. Pousse dans les talons pour monter le bassin jusqu'à aligner genoux, hanches et épaules. Serre les fessiers 2 s en haut." },
  dips: { label: "Dips sur chaise", dur: 2.4, prop: "chair", frames: [{ h: [53, 22], n: [50, 30], p: [49, 52], k1: [63, 56], f1: [67, 72], e1: [47, 40], w1: [45, 50] }, { h: [53, 32], n: [50, 40], p: [49, 62], k1: [63, 62], f1: [67, 72], e1: [38, 40], w1: [45, 50] }], cue: "Dos à une chaise stable, mains sur le bord de l'assise. Plie les coudes vers l'arrière pour descendre les fesses, puis pousse pour remonter." },
  plank: { label: "Planche", dur: 3, frames: [{ h: [89, 55], n: [80, 58], p: [51, 62], k1: [36, 66], f1: [22, 71], e1: [80, 71], w1: [92, 71] }, { h: [89, 55], n: [80, 58], p: [51, 61], k1: [36, 66], f1: [22, 71], e1: [80, 71], w1: [92, 71] }], cue: "Appui sur les avant-bras et la pointe des pieds. Corps parfaitement droit, ventre et fessiers serrés, respire normalement." },
  hollow: { label: "Hollow body", dur: 2.4, frames: [{ h: [36, 60], n: [43, 64], p: [62, 70], k1: [78, 65], f1: [93, 60], e1: [33, 60], w1: [22, 57] }, { h: [36, 62], n: [43, 65], p: [62, 70], k1: [78, 66], f1: [93, 63], e1: [33, 62], w1: [22, 60] }], cue: "Sur le dos, bas du dos plaqué au sol. Décolle épaules et jambes tendues, bras le long des oreilles, et tiens la position en banane." },
  pronepull: { label: "Tirage au sol", dur: 2.6, frames: [{ h: [31, 62], n: [40, 66], p: [62, 70], k1: [78, 71], f1: [94, 71], e1: [30, 63], w1: [19, 59] }, { h: [31, 62], n: [40, 66], p: [62, 70], k1: [78, 71], f1: [94, 71], e1: [51, 61], w1: [42, 56] }], cue: "À plat ventre, poitrine et bras décollés, bras tendus devant. Ramène les coudes vers les hanches en serrant les omoplates (comme une traction), tiens 2 s, puis retends les bras sans reposer la poitrine." },
  superman: { label: "Superman", dur: 2.4, frames: [{ h: [30, 68], n: [40, 70], p: [62, 70], k1: [78, 71], f1: [94, 71], e1: [29, 70], w1: [18, 70] }, { h: [31, 62], n: [40, 66], p: [62, 70], k1: [78, 69], f1: [93, 64], e1: [30, 63], w1: [19, 59] }], cue: "À plat ventre, bras tendus devant. Décolle en même temps bras, poitrine et jambes, tiens 1 s, puis redescends." },
  climber: { label: "Mountain climbers", dur: 0.9, frames: [{ ...PU_UP, k1: [66, 62], f1: [58, 70], k2: [37, 65], f2: [22, 71] }, { ...PU_UP, k1: [37, 65], f1: [22, 71], k2: [66, 62], f2: [58, 70] }], cue: "En position de pompe bras tendus, ramène un genou vers la poitrine puis l'autre, en alternance rapide, bassin bas." },
  burpee: { label: "Burpee", dur: 3.6, frames: [STAND, CROUCH, PU_UP, CROUCH, sh(ARMS_UP, 0, -8)], cue: "Accroupis-toi mains au sol, lance les pieds en arrière en planche, ramène-les, puis saute bras en l'air. Sans saut : recule et ramène les pieds un par un." },
  highknees: { label: "Montées de genoux", dur: 0.8, frames: [{ ...STAND, k1: [72, 42], f1: [70, 56], e1: [66, 31], w1: [72, 25], e2: [54, 32], w2: [52, 42] }, { ...STAND, k2: [72, 42], f2: [70, 56], e1: [54, 32], w1: [52, 42], e2: [66, 31], w2: [72, 25] }], cue: "Course sur place en montant les genoux à hauteur de hanches, bras qui accompagnent. Sans impact : marche rapide genoux hauts." },
  inchworm: { label: "Inchworm", dur: 4, frames: [sh(STAND, -28, 0), { h: [46, 68], n: [42, 62], p: [32, 44], k1: [31, 58], f1: [30, 72], e1: [44, 67], w1: [46, 72] }, PU_UP, { h: [46, 68], n: [42, 62], p: [32, 44], k1: [31, 58], f1: [30, 72], e1: [44, 67], w1: [46, 72] }], cue: "Debout, penche-toi pour poser les mains au sol, avance-les jusqu'à la position de pompe, puis reviens et redresse-toi." },
  jacks: { label: "Jumping jacks", dur: 1.2, frames: [SK_ST, { h: [60, 10], n: [60, 18], p: [60, 40], k1: [52, 55], f1: [46, 70], k2: [68, 55], f2: [74, 70], e1: [50, 10], w1: [44, 0], e2: [70, 10], w2: [76, 0] }], cue: "Vue de face. Saute en écartant pieds et bras, puis reviens pieds joints, bras le long du corps." },
  walk: { label: "Marche", dur: 1.4, frames: [{ ...STAND, k1: [66, 57], f1: [70, 72], k2: [56, 58], f2: [50, 71], e1: [64, 32], w1: [68, 42], e2: [56, 32], w2: [52, 42] }, { ...STAND, k2: [66, 57], f2: [70, 72], k1: [56, 58], f1: [50, 71], e2: [64, 32], w2: [68, 42], e1: [56, 32], w1: [52, 42] }], cue: "Marche d'un bon pas, en respirant un peu plus fort que d'habitude mais en pouvant encore parler." },
  mobility: { label: "Rotations des bras", dur: 2.4, frames: [{ ...SK_ST, e1: [49, 22], w1: [38, 22], e2: [71, 22], w2: [82, 22] }, { ...SK_ST, e1: [53, 11], w1: [46, 1], e2: [67, 11], w2: [74, 1] }, { ...SK_ST, e1: [49, 22], w1: [38, 22], e2: [71, 22], w2: [82, 22] }, { ...SK_ST, e1: [52, 31], w1: [46, 40], e2: [68, 31], w2: [74, 40] }], cue: "Vue de face. Grands cercles avec les bras tendus, lents et contrôlés, puis dans l'autre sens. Fais de même avec les hanches." },
};

const YT: Record<string, string> = {
  pushup: "pompes technique débutant", squat: "squat poids du corps technique", jumpsquat: "jump squat technique",
  lunge: "fente arrière technique", bulgarian: "split squat bulgare chaise technique", skater: "skater exercice fente latérale",
  bridge: "pont fessier au sol technique", pronepull: "superman pull exercice dos au sol", dips: "dips sur chaise technique",
  plank: "planche gainage technique débutant", hollow: "hollow body hold débutant", superman: "exercice superman dos au sol",
  climber: "mountain climbers technique", burpee: "burpee technique débutant", highknees: "montées de genoux exercice",
  inchworm: "inchworm exercice", jacks: "jumping jacks exercice", walk: "marche rapide technique",
  mobility: "échauffement rotations bras hanches",
};
export const ytUrl = (k: string | null, name: string) =>
  "https://www.youtube.com/results?search_query=" + encodeURIComponent((k && YT[k]) || name + " exercice technique");

const norm = (s: string) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export function exKey(name: string): string | null {
  const n = norm(name);
  if (/burpee/.test(n)) return "burpee";
  if (/mountain|grimpeur/.test(n)) return "climber";
  if (/squat/.test(n) && /jump|saut/.test(n)) return "jumpsquat";
  if (/bulgar/.test(n)) return "bulgarian";
  if (/skater|lateral/.test(n)) return "skater";
  if (/fente/.test(n)) return "lunge";
  if (/squat/.test(n)) return "squat";
  if (/pompe|push/.test(n)) return "pushup";
  if (/pont|hip thrust|fessier/.test(n)) return "bridge";
  if (/tirage au sol|tirage allonge|y-t-w|ytw|snow angel/.test(n)) return "pronepull";
  if (/dip/.test(n)) return "dips";
  if (/hollow/.test(n)) return "hollow";
  if (/superman/.test(n)) return "superman";
  if (/planche|gainage/.test(n)) return "plank";
  if (/genou|high knee|course sur place/.test(n)) return "highknees";
  if (/inchworm|chenille/.test(n)) return "inchworm";
  if (/jack/.test(n)) return "jacks";
  if (/marche/.test(n)) return "walk";
  if (/mobilit|rotation|cercle/.test(n)) return "mobility";
  return null;
}

const SEGS: [string, string, string][] = [
  ["n", "p", ""], ["p", "k2", "far"], ["k2", "f2", "far"], ["n", "e2", "far"], ["e2", "w2", "far"],
  ["p", "k1", ""], ["k1", "f1", ""], ["n", "e1", ""], ["e1", "w1", ""],
];

function figSVG(key: string, frameIdx: number, animate: boolean) {
  const ex = EX[key];
  const fr = ex.frames.map(P);
  const n = fr.length;
  const anim = animate && n > 1;
  const kt = Array.from({ length: n + 1 }, (_, i) => (i / n).toFixed(3)).join(";");
  const ks = Array(n).fill(".45 0 .55 1").join(";");
  const A = (attr: string, get: (f: Pose) => number) =>
    anim
      ? `<animate attributeName="${attr}" values="${fr.map(get).concat([get(fr[0])]).join(";")}" keyTimes="${kt}" calcMode="spline" keySplines="${ks}" dur="${ex.dur}s" repeatCount="indefinite"/>`
      : "";
  const f0 = fr[frameIdx || 0];
  const segs = SEGS.map(([a, b, c]) =>
    `<line${c ? ' class="far"' : ""} x1="${f0[a][0]}" y1="${f0[a][1]}" x2="${f0[b][0]}" y2="${f0[b][1]}">` +
    A("x1", (f) => f[a][0]) + A("y1", (f) => f[a][1]) + A("x2", (f) => f[b][0]) + A("y2", (f) => f[b][1]) + "</line>",
  ).join("");
  const head = `<circle r="5.5" cx="${f0.h[0]}" cy="${f0.h[1]}">${A("cx", (f) => f.h[0])}${A("cy", (f) => f.h[1])}</circle>`;
  return `<svg class="fig" viewBox="0 -8 120 84" role="img" aria-label="${ex.label}"><line class="floor" x1="4" y1="74.5" x2="116" y2="74.5"/>${(ex.prop && PROPS[ex.prop]) || ""}${segs}${head}</svg>`;
}

export function figHTML(key: string | null): string {
  if (!key || !EX[key]) return "";
  const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (reduce && EX[key].frames.length > 1)
    return `<div class="figpair">${figSVG(key, 0, false)}${figSVG(key, 1, false)}</div>`;
  return figSVG(key, 0, true);
}
