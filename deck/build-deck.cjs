// Karios product presentation. Build:
//   DECK_MODULES=<node_modules with pptxgenjs, react-icons, react, react-dom, sharp> \
//   APPLY_THEME=<pptx skill>/scripts/apply_theme.js node deck/build-deck.cjs
// Output: deck/Karios-Product-Presentation.pptx
const path = require("path");
const fs = require("fs");
// All generator libraries come from one folder (DECK_MODULES), so the deck
// never mixes them with the app's own React version.
const { createRequire } = require("module");
const req = process.env.DECK_MODULES ? createRequire(path.join(process.env.DECK_MODULES, "x.js")) : require;
const pptxgen = req("pptxgenjs");
const sharp = req("sharp");
const React = req("react");
const { renderToStaticMarkup } = req("react-dom/server");
const lu = req("react-icons/lu");

const ROOT = __dirname;
const SHOT = (n) => path.join(ROOT, "shots", `${n}.png`);
const BRAND = path.join(ROOT, "..", "public", "brand");
const OUT = path.join(ROOT, "Karios-Product-Presentation.pptx");

// ------------------------------------------------------------------ theme
const THEME = {
  name: "Karios",
  headFontFace: "Arial",
  bodyFontFace: "Arial",
  colors: {
    dk1: "17212B", // ink
    lt1: "FFFFFF",
    dk2: "1C2733", // navy (app top bar)
    lt2: "EEF1F4", // app background
    accent1: "0B6E8A", // steel blue
    accent2: "E13B2D", // signal red
    accent3: "F5A623", // signal amber
    accent4: "2BB673", // signal green
    accent5: "5C6B78", // slate
    accent6: "D5DBE1", // line
    hlink: "0B6E8A",
    folHlink: "085A71",
  },
};
const HEX = {
  ink: "17212B",
  navy: "1C2733",
  navy2: "263445",
  bg: "EEF1F4",
  blue: "0B6E8A",
  blueSoft: "E3F1F5",
  red: "E13B2D",
  redSoft: "FDECEC",
  amber: "F5A623",
  amberSoft: "FFF3E0",
  green: "2BB673",
  greenSoft: "E7F6EE",
  slate: "5C6B78",
  line: "D5DBE1",
  muted: "8A97A4",
  barText: "BCC6D2",
};

// ------------------------------------------------------------------ assets
async function iconPng(name, color, size = 256) {
  const Comp = lu[name];
  if (!Comp) throw new Error(`icon ${name}`);
  const svg = renderToStaticMarkup(React.createElement(Comp, { size, color: `#${color}`, strokeWidth: 1.75 }));
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  return "image/png;base64," + buf.toString("base64");
}
async function svgPng(file, height) {
  const buf = await sharp(fs.readFileSync(file), { density: 400 }).resize({ height }).png().toBuffer();
  const meta = await sharp(buf).metadata();
  return { data: "image/png;base64," + buf.toString("base64"), ratio: meta.width / meta.height };
}
function imgRatio(file) {
  const b = fs.readFileSync(file);
  return b.readUInt32BE(16) / b.readUInt32BE(20); // PNG IHDR width/height
}

(async () => {
  const pres = new pptxgen();
  pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5
  pres.author = "Karios";
  pres.company = "Karios";
  pres.title = "Karios — Product presentation";
  pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
  const C = pres.SchemeColor;

  const markDark = await svgPng(path.join(BRAND, "karios-mark-dark.svg"), 300);
  const markLight = await svgPng(path.join(BRAND, "karios-mark-light.svg"), 300);
  const wordLight = path.join(BRAND, "karios-wordmark-light.png");
  const wordDark = path.join(BRAND, "karios-wordmark-dark.png");
  const wordRatio = imgRatio(wordDark);

  // ---------------------------------------------------------------- layouts
  pres.defineSlideMaster({
    title: "CONTENT",
    background: { color: "FFFFFF" },
    objects: [
      { image: { x: 0.6, y: 6.98, h: 0.22, w: 0.22 * markDark.ratio, data: markDark.data } },
      { image: { x: 0.6 + 0.22 * markDark.ratio + 0.08, y: 7.02, h: 0.14, w: 0.14 * wordRatio, path: wordDark } },
      {
        placeholder: {
          options: { name: "title", type: "title", x: 0.6, y: 0.72, w: 12.13, h: 0.72, fontSize: 28, bold: true, color: C.text1, valign: "top", align: "left", margin: 0 },
          text: "",
        },
      },
    ],
    slideNumber: { x: 12.33, y: 6.98, w: 0.4, h: 0.25, fontSize: 9, color: HEX.muted, align: "right" },
  });
  pres.defineSlideMaster({
    title: "DARK",
    background: { color: HEX.navy },
    objects: [],
  });

  const kicker = (slide, text, dark = false) => {
    const x = 0.6;
    const y = 0.42;
    [HEX.red, HEX.amber, HEX.green].forEach((c, i) =>
      slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: x + i * 0.13, y: y + 0.02, w: 0.1, h: 0.12, rectRadius: 0.02, fill: { color: c }, line: { color: c }, objectName: `kicker-light-${i}` }),
    );
    slide.addText(text.toUpperCase(), {
      x: x + 0.48, y: y - 0.04, w: 8, h: 0.25, margin: 0, fontSize: 11, bold: true, charSpacing: 2,
      color: dark ? HEX.barText : HEX.blue, isTextBox: true, objectName: "kicker",
    });
  };

  // Screenshot in a thin frame with a soft shadow. Returns its height.
  const shot = (slide, name, x, y, w, opts = {}) => {
    const r = imgRatio(SHOT(name));
    const h = opts.h ?? w / r;
    slide.addShape(pres.shapes.RECTANGLE, {
      x, y, w, h,
      fill: { color: "FFFFFF" },
      line: { color: HEX.line, width: 0.75 },
      shadow: { type: "outer", color: "1C2733", opacity: 0.18, blur: 14, offset: 4, angle: 90 },
      objectName: `${name}-frame`,
    });
    const img = { path: SHOT(name), x, y, w, h, altText: opts.alt ?? `Karios screen: ${name}`, objectName: `${name}-screen` };
    if (opts.h) img.sizing = { type: "cover", w, h };
    slide.addImage(img);
    return h;
  };

  const iconCircle = async (slide, icon, x, y, d, bg, fg) => {
    slide.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: bg }, line: { color: bg }, objectName: `icon-bg-${icon}` });
    const pad = d * 0.25;
    slide.addImage({ data: await iconPng(icon, fg), x: x + pad, y: y + pad, w: d - 2 * pad, h: d - 2 * pad, objectName: `icon-${icon}` });
  };

  const body = (slide, items, x, y, w, h, size = 15) => {
    slide.addText(
      items.map((t, i) => {
        const parts = Array.isArray(t) ? t : [t];
        return parts.map((p, j) => ({
          text: typeof p === "string" ? p : p.text,
          options: {
            bold: typeof p === "object" && p.bold,
            color: typeof p === "object" && p.color ? p.color : HEX.ink,
            bullet: j === 0 ? { code: "25AA", indent: 18 } : undefined,
            breakLine: j === parts.length - 1 && i < items.length - 1,
            paraSpaceAfter: 10,
          },
        }));
      }).flat(),
      { x, y, w, h, fontSize: size, valign: "top", margin: 0, isTextBox: true, color: HEX.ink },
    );
  };

  // ================================================================ 1 · cover
  pres.addSection({ title: "Opening" });
  {
    const s = pres.addSlide({ masterName: "DARK", sectionTitle: "Opening" });
    s.addImage({ data: markLight.data, x: 0.8, y: 0.75, h: 0.62, w: 0.62 * markLight.ratio, objectName: "logo-mark" });
    s.addImage({ path: wordLight, x: 0.8 + 0.62 * markLight.ratio + 0.15, y: 0.86, h: 0.38, w: 0.38 * wordRatio, objectName: "logo-word" });
    s.addText("Breakdowns answered\nin minutes, not hours", {
      x: 0.8, y: 2.3, w: 6.0, h: 1.5, fontSize: 36, bold: true, color: "FFFFFF", margin: 0, valign: "top", isTextBox: true, objectName: "cover-title",
    });
    s.addText("Breakdown response and maintenance platform for manufacturing plants", {
      x: 0.8, y: 4.05, w: 5.6, h: 0.8, fontSize: 18, color: HEX.barText, margin: 0, valign: "top", isTextBox: true, objectName: "cover-sub",
    });
    s.addText("Product presentation  ·  December 2026", {
      x: 0.8, y: 6.55, w: 6, h: 0.3, fontSize: 12, color: HEX.muted, margin: 0, isTextBox: true, objectName: "cover-date",
    });
    const w = 6.9;
    const h = w / imgRatio(SHOT("cockpit"));
    s.addShape(pres.shapes.RECTANGLE, { x: 7.05, y: 1.55, w, h, fill: { color: HEX.navy2 }, line: { color: "3A4B5E", width: 0.75 }, shadow: { type: "outer", color: "000000", opacity: 0.45, blur: 24, offset: 8, angle: 90 }, objectName: "cover-shot-frame" });
    s.addImage({ path: SHOT("cockpit"), x: 7.05, y: 1.55, w, h, altText: "Karios cockpit", objectName: "cover-shot" });
    s.addNotes(
      "Open with the promise, not the software. Every plant already knows its machines break down; what they rarely measure is how long a broken machine waits before a technician even knows about it. Karios is built to remove that wait.",
    );
  }

  // ================================================================ 2 · problem
  pres.addSection({ title: "The problem" });
  {
    const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "The problem" });
    kicker(s, "The problem");
    s.addText("Today, a breakdown travels by phone and radio", { placeholder: "title" });
    s.addText("A typical chain in a plant without a dispatch system. Each hand-off waits for someone who is busy elsewhere.", {
      x: 0.6, y: 1.45, w: 11.5, h: 0.4, fontSize: 15, color: HEX.slate, margin: 0, isTextBox: true,
    });
    const steps = [
      ["LuHardHat", "Operator leaves the machine to find the supervisor", 10],
      ["LuPhone", "Busy supervisor calls the maintenance lead", 10],
      ["LuPhoneMissed", "Lead is on another job, calls back later", 20],
      ["LuUserSearch", "Lead phones technicians to find who is free", 20],
      ["LuFootprints", "Technician walks to the machine", 20],
    ];
    const cardW = 2.25;
    const gap = 0.22;
    for (let i = 0; i < steps.length; i++) {
      const [icon, text, min] = steps[i];
      const x = 0.6 + i * (cardW + gap);
      const travel = i === steps.length - 1;
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 2.2, w: cardW, h: 2.25, rectRadius: 0.06, fill: { color: travel ? "F6F8FA" : HEX.bg }, line: { color: HEX.line, width: 0.75 }, objectName: `step-${i + 1}` });
      await iconCircle(s, icon, x + 0.25, 2.45, 0.55, travel ? HEX.line : "FFFFFF", travel ? HEX.slate : HEX.red);
      s.addText(`${min} min`, { x: x + 0.95, y: 2.5, w: 1.2, h: 0.45, fontSize: 22, bold: true, color: travel ? HEX.slate : HEX.red, margin: 0, valign: "middle", isTextBox: true });
      s.addText(text, { x: x + 0.25, y: 3.2, w: cardW - 0.45, h: 1.1, fontSize: 14, color: HEX.ink, margin: 0, valign: "top", isTextBox: true });
      if (i < steps.length - 1) {
        s.addImage({ data: await iconPng("LuChevronRight", HEX.muted), x: x + cardW + 0.01, y: 3.2, w: 0.2, h: 0.2 });
      }
    }
    // proportional timeline
    const tx = 0.6;
    const tw = 12.13;
    const scale = tw / 80;
    let cx = tx;
    const segs = [[10, HEX.red], [10, HEX.red], [20, HEX.red], [20, HEX.red], [20, "B7C1CB"]];
    segs.forEach(([m, c], i) => {
      s.addShape(pres.shapes.RECTANGLE, { x: cx, y: 4.95, w: m * scale - 0.04, h: 0.32, fill: { color: c, transparency: i < 4 ? 15 * (i % 2) : 0 }, line: { color: c, width: 0 }, objectName: `timeline-${i}` });
      cx += m * scale;
    });
    s.addText([
      { text: "60 min", options: { bold: true, color: HEX.red } },
      { text: " before the right technician even knows", options: { color: HEX.ink } },
    ], { x: tx, y: 5.4, w: 7.2, h: 0.4, fontSize: 16, margin: 0, isTextBox: true });
    s.addText([
      { text: "80 min", options: { bold: true, color: HEX.ink } },
      { text: " before a wrench touches the machine", options: { color: HEX.slate } },
    ], { x: 7.8, y: 5.4, w: 4.93, h: 0.4, fontSize: 16, margin: 0, align: "right", isTextBox: true });
    s.addNotes(
      "Walk through the chain step by step and ask the room how close it is to their reality. The operator leaves the machine to find a supervisor (10 min). The supervisor, busy, calls the maintenance lead (10 min). The lead is on another job and calls back (20 min). The lead does not know who is free, so he phones technicians one by one (20 min). The technician then walks to the machine (20 min). Sixty minutes are pure communication: nobody is working on the machine yet.",
    );
  }

  // ================================================================ 3 · shift
  {
    const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "The problem" });
    kicker(s, "The Karios difference");
    s.addText("The breakdown goes straight to the right technician", { placeholder: "title" });
    const x0 = 2.6;
    const tw = 7.0;
    const scale = tw / 80;
    const rows = [
      { label: "Phone and radio", ack: 60, color: HEX.red, y: 2.2, note: "60 min to acknowledge" },
      { label: "With Karios", ack: 10, color: HEX.green, y: 3.5, note: "~10 min to acknowledge" },
    ];
    for (const r of rows) {
      s.addText(r.label, { x: 0.6, y: r.y, w: 1.9, h: 0.6, fontSize: 16, bold: true, color: HEX.ink, margin: 0, valign: "middle", isTextBox: true });
      s.addShape(pres.shapes.RECTANGLE, { x: x0, y: r.y, w: r.ack * scale, h: 0.6, fill: { color: r.color }, line: { color: r.color, width: 0 }, objectName: `bar-ack-${r.label}` });
      s.addShape(pres.shapes.RECTANGLE, { x: x0 + r.ack * scale + 0.04, y: r.y, w: 20 * scale, h: 0.6, fill: { color: "C9D1D9" }, line: { color: "C9D1D9", width: 0 }, objectName: `bar-travel-${r.label}` });
      s.addText(r.note, { x: x0, y: r.y + 0.66, w: 4.5, h: 0.3, fontSize: 12, color: HEX.slate, margin: 0, isTextBox: true });
    }
    s.addText("Grey: walking to the machine, unchanged", { x: x0 + 30 * scale + 0.15, y: 3.5, w: 2.6, h: 0.6, fontSize: 12, color: HEX.muted, margin: 0, valign: "middle", isTextBox: true });
    // callout
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 10.0, y: 2.0, w: 2.73, h: 2.55, rectRadius: 0.06, fill: { color: HEX.greenSoft }, line: { color: HEX.greenSoft }, objectName: "callout" });
    s.addText("–50 min", { x: 10.2, y: 2.25, w: 2.4, h: 0.8, fontSize: 40, bold: true, color: "1E8A55", margin: 0, isTextBox: true });
    s.addText("of waiting removed from every breakdown", { x: 10.2, y: 3.1, w: 2.35, h: 1.0, fontSize: 15, color: HEX.ink, margin: 0, valign: "top", isTextBox: true });
    // how
    const how = [
      ["LuSiren", "Declared at the machine", "The operator taps the symptom. No walking, no searching."],
      ["LuUserCheck", "Routed to who is free", "Karios knows shifts, breaks, current jobs and skills."],
      ["LuBellRing", "On the technician's phone", "Push notification in seconds. Escalation after 10 minutes."],
    ];
    for (let i = 0; i < how.length; i++) {
      const x = 0.6 + i * 4.1;
      await iconCircle(s, how[i][0], x, 5.0, 0.6, HEX.blueSoft, HEX.blue);
      s.addText(how[i][1], { x: x + 0.78, y: 5.0, w: 3.15, h: 0.32, fontSize: 15, bold: true, color: HEX.ink, margin: 0, isTextBox: true });
      s.addText(how[i][2], { x: x + 0.78, y: 5.36, w: 3.15, h: 0.7, fontSize: 13, color: HEX.slate, margin: 0, valign: "top", isTextBox: true });
    }
    s.addNotes(
      "This is the core promise: we do not make technicians repair faster, we remove the waiting before the repair starts. The hour of phone tag becomes about ten minutes, because the information goes straight from the machine to the technician who is actually available. Our commitment to customers: acknowledgment time cut by more than half.",
    );
  }

  // ================================================================ 4 · business case
  pres.addSection({ title: "Business case" });
  {
    const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Business case" });
    kicker(s, "Business case");
    s.addText("Half the waiting is worth $1.15M a year", { placeholder: "title" });
    const stats = [
      ["$1,000", "cost of one hour of machine downtime"],
      ["10 h", "downtime per day, all machines combined"],
      ["$10,000", "lost every production day"],
      ["$2.3M", "lost per year (230 production days)"],
    ];
    const w = 2.62;
    for (let i = 0; i < stats.length; i++) {
      const x = 0.6 + i * (w + 0.25);
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 1.75, w, h: 1.9, rectRadius: 0.06, fill: { color: HEX.bg }, line: { color: HEX.bg }, objectName: `stat-${i}` });
      s.addText(stats[i][0], { x: x + 0.25, y: 1.95, w: w - 0.5, h: 0.8, fontSize: 34, bold: true, color: i === 3 ? HEX.red : HEX.ink, margin: 0, isTextBox: true });
      s.addText(stats[i][1], { x: x + 0.25, y: 2.8, w: w - 0.5, h: 0.7, fontSize: 14, color: HEX.slate, margin: 0, valign: "top", isTextBox: true });
      if (i < stats.length - 1) {
        s.addText(i === 0 ? "×" : i === 1 ? "=" : "→", { x: x + w, y: 2.35, w: 0.25, h: 0.5, fontSize: 20, bold: true, color: HEX.muted, align: "center", margin: 0, isTextBox: true });
      }
    }
    // result band
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.6, y: 4.05, w: 12.13, h: 1.85, rectRadius: 0.06, fill: { color: HEX.navy }, line: { color: HEX.navy }, objectName: "result" });
    s.addText("$1.15M", { x: 1.0, y: 4.3, w: 4.2, h: 1.3, fontSize: 60, bold: true, color: "FFFFFF", margin: 0, valign: "middle", isTextBox: true });
    s.addText([
      { text: "recovered every year", options: { bold: true, color: "FFFFFF", breakLine: true } },
      { text: "when Karios halves the time between the breakdown and the technician's response.", options: { color: HEX.barText } },
    ], { x: 5.3, y: 4.45, w: 7.0, h: 1.1, fontSize: 18, margin: 0, valign: "middle", isTextBox: true });
    s.addText("Illustrative plant. In a pilot we replace these figures with your own cost of downtime, downtime hours and production calendar.", {
      x: 0.6, y: 6.2, w: 12.13, h: 0.35, fontSize: 11, color: HEX.muted, margin: 0, isTextBox: true,
    });
    s.addNotes(
      "Keep the arithmetic simple and let them check it. One hour of downtime at $1,000, ten hours of downtime per day across all machines: $10,000 a day, $2.3 million a year over 230 production days. If Karios halves the response part of that downtime, which is the conservative reading of the 60-to-10-minute shift, that is $1.15 million a year. Then ask them for their own cost per hour: the model is theirs to fill in during the pilot.",
    );
  }

  // ================================================================ 5 · how it works overview
  pres.addSection({ title: "How Karios works" });
  {
    const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "How Karios works" });
    kicker(s, "How Karios works");
    s.addText("One loop, from the breakdown to its prevention", { placeholder: "title" });
    const steps = [
      ["LuSiren", "Declare", "Operator reports the symptom at the machine or station", HEX.red],
      ["LuUserCheck", "Dispatch", "Best available technician notified on the phone", HEX.blue],
      ["LuTimer", "Escalate", "No answer in 10 minutes: the whole team is alerted", HEX.amber],
      ["LuWrench", "Repair", "Acknowledged, time-stamped, closed with a checklist", HEX.blue],
      ["LuChartColumn", "Measure", "MTTA, MTTR, MTBF and availability, live", HEX.blue],
      ["LuCalendarCheck", "Prevent", "Work orders and recurring preventive plans", HEX.green],
    ];
    const w = 1.82;
    const gap = 0.24;
    for (let i = 0; i < steps.length; i++) {
      const [icon, name, desc, color] = steps[i];
      const x = 0.6 + i * (w + gap);
      await iconCircle(s, icon, x + (w - 0.95) / 2, 2.1, 0.95, color === HEX.amber ? HEX.amberSoft : color === HEX.red ? HEX.redSoft : color === HEX.green ? HEX.greenSoft : HEX.blueSoft, color === HEX.amber ? "C77C00" : color === HEX.green ? "1E8A55" : color);
      s.addText(String(i + 1).padStart(2, "0"), { x, y: 3.25, w, h: 0.3, fontSize: 12, bold: true, color: HEX.muted, align: "center", margin: 0, isTextBox: true });
      s.addText(name, { x, y: 3.55, w, h: 0.45, fontSize: 20, bold: true, color: HEX.ink, align: "center", margin: 0, isTextBox: true });
      s.addText(desc, { x, y: 4.1, w, h: 1.2, fontSize: 14, color: HEX.slate, align: "center", margin: 0, valign: "top", isTextBox: true });
      if (i < steps.length - 1) s.addImage({ data: await iconPng("LuArrowRight", "B7C1CB"), x: x + w + 0.02, y: 2.45, w: 0.2, h: 0.2 });
    }
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.6, y: 5.6, w: 12.13, h: 0.75, rectRadius: 0.05, fill: { color: HEX.bg }, line: { color: HEX.bg }, objectName: "loop-note" });
    s.addText("Every breakdown feeds the history that drives the next preventive plan: the loop closes on itself.", {
      x: 0.9, y: 5.6, w: 11.6, h: 0.75, fontSize: 15, color: HEX.ink, margin: 0, valign: "middle", isTextBox: true,
    });
    s.addNotes("This slide is the map for the next ten minutes. Each of the six steps has its own slide with the real screens.");
  }

  // ================================================================ 6 · declare
  {
    const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "How Karios works" });
    kicker(s, "Step 1 · Declare");
    s.addText("Operators declare a breakdown in two taps", { placeholder: "title" });
    body(s, [
      [{ text: "Station tablet or machine terminal. ", bold: true }, "Unlocked once with a PIN, it stays on the line all shift."],
      [{ text: "Symptom and area in two taps: ", bold: true }, "won't start, leak, jam, alarm, smoke, noise."],
      [{ text: "The clock starts at the second the machine stops, ", bold: true }, "not when someone finally picks up the phone."],
      [{ text: "Large, glove-friendly buttons ", bold: true }, "readable from a distance, in a dark theme for the shop floor."],
    ], 0.6, 1.8, 4.6, 4.5);
    shot(s, "station-declare", 5.7, 1.65, 7.03, { alt: "Station screen: declaring a breakdown with a symptom" });
    s.addNotes(
      "Show how little the operator has to do: tap the machine, tap the symptom. Nobody leaves the line. The time stamp is taken at that moment, so the downtime clock is honest from the first second.",
    );
  }

  // ================================================================ 7 · dispatch
  {
    const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "How Karios works" });
    kicker(s, "Step 2 · Dispatch");
    s.addText("The right technician is notified in seconds", { placeholder: "title" });
    const rules = [
      ["LuClock", "On shift and not on break", "Shifts, breaks, absences and exceptions are built in."],
      ["LuWrench", "Not already on a repair", "Busy technicians are skipped automatically."],
      ["LuZap", "Skills that match the fault", "Electrical faults go to electricians first."],
      ["LuUsers", "Preferred technicians per machine", "The people who know that machine are asked first."],
      ["LuRefreshCw", "Fair rotation", "The load is spread across the team, shift after shift."],
    ];
    for (let i = 0; i < rules.length; i++) {
      const y = 1.8 + i * 0.92;
      await iconCircle(s, rules[i][0], 0.6, y, 0.6, HEX.blueSoft, HEX.blue);
      s.addText(rules[i][1], { x: 1.4, y: y - 0.02, w: 6.2, h: 0.32, fontSize: 16, bold: true, color: HEX.ink, margin: 0, isTextBox: true });
      s.addText(rules[i][2], { x: 1.4, y: y + 0.32, w: 6.2, h: 0.32, fontSize: 14, color: HEX.slate, margin: 0, isTextBox: true });
    }
    // phone with lock-screen notification
    const px = 8.9;
    const py = 1.45;
    const pw = 2.85;
    const ph = 5.35;
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: px, y: py, w: pw, h: ph, rectRadius: 0.38, fill: { color: "0F141A" }, line: { color: "0F141A" }, shadow: { type: "outer", color: "1C2733", opacity: 0.3, blur: 18, offset: 6, angle: 90 }, objectName: "phone" });
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: px + 0.12, y: py + 0.12, w: pw - 0.24, h: ph - 0.24, rectRadius: 0.3, fill: { color: "243447" }, line: { color: "243447" }, objectName: "phone-screen" });
    s.addText("13:04", { x: px, y: py + 0.55, w: pw, h: 0.7, fontSize: 40, color: "FFFFFF", align: "center", margin: 0, isTextBox: true });
    s.addText("Monday 30 November", { x: px, y: py + 1.22, w: pw, h: 0.3, fontSize: 11, color: HEX.barText, align: "center", margin: 0, isTextBox: true });
    const nx = px + 0.25;
    const nw = pw - 0.5;
    const notif = (y, title, line, icon) => {
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: nx, y, w: nw, h: 0.95, rectRadius: 0.12, fill: { color: "FFFFFF", transparency: 8 }, line: { color: "FFFFFF", transparency: 8 }, objectName: `notif-${title}` });
      s.addImage({ data: markDark.data, x: nx + 0.12, y: y + 0.12, h: 0.22, w: 0.22 * markDark.ratio });
      s.addText([
        { text: "KARIOS", options: { bold: true, color: HEX.slate, fontSize: 8 } },
        { text: "   now", options: { color: HEX.muted, fontSize: 8 } },
      ], { x: nx + 0.4, y: y + 0.1, w: nw - 0.5, h: 0.25, margin: 0, isTextBox: true });
      s.addText(title, { x: nx + 0.12, y: y + 0.36, w: nw - 0.24, h: 0.25, fontSize: 11, bold: true, color: HEX.ink, margin: 0, isTextBox: true });
      s.addText(line, { x: nx + 0.12, y: y + 0.6, w: nw - 0.24, h: 0.25, fontSize: 9.5, color: HEX.slate, margin: 0, isTextBox: true });
    };
    notif(py + 1.85, "Shear 03 DOWN", "at 13:04 · Stuck / jammed · Infeed");
    notif(py + 2.95, "WO-000017 assigned to you", "Replace worn infeed chain links");
    s.addText("Tap to acknowledge", { x: px, y: py + ph - 0.75, w: pw, h: 0.3, fontSize: 10, color: HEX.barText, align: "center", margin: 0, isTextBox: true });
    s.addNotes(
      "This is where the hour disappears. Karios already knows who is on shift, who is on a break, who is busy on another machine and who is an electrician. It picks the best available technician and notifies their phone. The supervisor no longer has to find people: the system does it in seconds, fairly, every time.",
    );
  }

  // ================================================================ 8 · escalate
  {
    const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "How Karios works" });
    kicker(s, "Step 3 · Escalate");
    s.addText("No breakdown is left waiting", { placeholder: "title" });
    // timeline track
    const x0 = 1.45;
    const x1 = 4.85;
    s.addShape(pres.shapes.LINE, { x: x0, y: 2.55, w: x1 - x0, h: 0, line: { color: HEX.line, width: 3 } });
    const marks = [
      [x0, "0 min", "Machine down", "Best available technician notified", HEX.red],
      [(x0 + x1) / 2, "≤ 10 min", "Technician takes it", "Everyone sees who is on it", HEX.green],
      [x1, "10 min", "No answer yet?", "All available technicians and supervisors alerted", HEX.amber],
    ];
    marks.forEach(([x, t, h, d, c], i) => {
      s.addShape(pres.shapes.OVAL, { x: x - 0.14, y: 2.41, w: 0.28, h: 0.28, fill: { color: c }, line: { color: "FFFFFF", width: 2 }, objectName: `mark-${i}` });
      s.addText(t, { x: x - 0.9, y: 1.8, w: 1.8, h: 0.4, fontSize: 16, bold: true, color: HEX.ink, align: "center", margin: 0, isTextBox: true });
      s.addText(h, { x: x - 0.82, y: 2.9, w: 1.64, h: 0.5, fontSize: 12, bold: true, color: HEX.ink, align: "center", valign: "top", margin: 0, isTextBox: true });
      s.addText(d, { x: x - 0.82, y: 3.42, w: 1.64, h: 1.0, fontSize: 11, color: HEX.slate, align: "center", margin: 0, valign: "top", isTextBox: true });
    });
    body(s, [
      [{ text: "Live countdown ", bold: true }, "on every open breakdown in the cockpit."],
      [{ text: "Supervisors can assign or reassign ", bold: true }, "technicians in one click."],
      [{ text: "False alarms are cancelled with a reason, ", bold: true }, "so they never distort the statistics."],
    ], 0.6, 4.6, 5.3, 2.0, 14);
    shot(s, "breakdowns", 6.3, 1.65, 6.43, { alt: "Open breakdowns with escalation countdown" });
    s.addNotes(
      "The safety net. If the first technician cannot respond within ten minutes, Karios escalates on its own to every available technician and to the supervisors. The breakdown cannot fall through the cracks because someone forgot to call back.",
    );
  }

  // ================================================================ 9 · live visibility
  {
    const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "How Karios works" });
    kicker(s, "Step 4 · See everything, live");
    s.addText("Everyone sees the plant status in real time", { placeholder: "title" });
    const h = shot(s, "cockpit", 0.6, 1.7, 7.4, { alt: "Karios cockpit" });
    s.addText("Cockpit for supervisors: every machine, every open breakdown, who is on shift", { x: 0.6, y: 1.7 + h + 0.15, w: 7.4, h: 0.35, fontSize: 12, color: HEX.slate, margin: 0, isTextBox: true });
    const kh = shot(s, "kiosk", 8.35, 1.7, 4.38, { alt: "Wall display heatmap" });
    s.addText("Wall display: the bigger the tile, the longer the machine has been down", { x: 8.35, y: 1.7 + kh + 0.15, w: 4.38, h: 0.6, fontSize: 12, color: HEX.slate, margin: 0, valign: "top", isTextBox: true });
    s.addNotes(
      "Two views of the same live data. The cockpit is for supervisors and maintenance managers: equipment status, open breakdowns with their countdown, technicians on shift and the maintenance backlog. The wall display is for everyone on the floor: the longer a machine is down, the bigger its tile, so nobody can ignore it.",
    );
  }

  // ================================================================ 10 · repair & close
  {
    const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "How Karios works" });
    kicker(s, "Step 5 · Repair and close");
    s.addText("Every repair closes with the facts, not a phone call", { placeholder: "title" });
    shot(s, "machine-record", 0.6, 1.65, 7.6, { alt: "Machine record with breakdown history" });
    body(s, [
      [{ text: "Acknowledged and time-stamped ", bold: true }, "by the technicians who take the job."],
      [{ text: "Closed with problem type, area and description, ", bold: true }, "plus a four-point safety checklist."],
      [{ text: "Follow-up work order in one click ", bold: true }, "when the fix is temporary or parts are missing."],
      [{ text: "A complete history per machine: ", bold: true }, "availability, MTTR and every intervention."],
    ], 8.6, 1.8, 4.13, 4.6, 14);
    s.addNotes(
      "When the technician closes the repair, Karios records what failed, where, how long it took and who did it. This is the data that maintenance teams never have when everything happens over the radio, and it is the basis for the next two slides: work orders and preventive maintenance.",
    );
  }

  // ================================================================ 11 · work orders
  pres.addSection({ title: "Maintenance" });
  {
    const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Maintenance" });
    kicker(s, "Work orders");
    s.addText("Work orders, with no separate maintenance software", { placeholder: "title" });
    shot(s, "work-orders", 0.6, 1.65, 7.3, { alt: "Work order list" });
    const mh = 4.9;
    const mw = mh * imgRatio(SHOT("mobile-wo"));
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 9.35, y: 1.55, w: mw + 0.2, h: mh + 0.2, rectRadius: 0.25, fill: { color: "0F141A" }, line: { color: "0F141A" }, shadow: { type: "outer", color: "1C2733", opacity: 0.3, blur: 16, offset: 6, angle: 90 }, objectName: "wo-phone" });
    s.addImage({ path: SHOT("mobile-wo"), x: 9.45, y: 1.65, w: mw, h: mh, altText: "Technician work orders on mobile" });
    s.addText("Corrective, preventive, inspection, improvement and safety jobs, each with a priority, due date, assignee and checklist. Technicians start, pause and complete them from their phone.", {
      x: 0.6, y: 1.65 + 7.3 / imgRatio(SHOT("work-orders")) + 0.2, w: 7.3, h: 0.7, fontSize: 13, color: HEX.slate, margin: 0, valign: "top", isTextBox: true,
    });
    s.addNotes(
      "Breakdowns are only half of maintenance. Karios also handles planned work: corrective follow-ups, inspections, improvements and safety jobs, each with a priority, a due date, an assignee and a checklist. The technician receives it on the phone and cannot close it until every step is checked. No extra CMMS licence is needed.",
    );
  }

  // ================================================================ 12 · PM
  {
    const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Maintenance" });
    kicker(s, "Preventive maintenance");
    s.addText("Preventive maintenance that plans itself", { placeholder: "title" });
    shot(s, "pm", 4.95, 1.65, 7.78, { alt: "Preventive maintenance plans" });
    const pts = [
      ["LuRepeat", "Recurring plans", "Weekly, monthly, quarterly or yearly. Closing one plans the next."],
      ["LuListChecks", "Tasks become work orders", "Each task carries its instructions and checklist."],
      ["LuGauge", "Planned time is not downtime", "PM never distorts availability or MTTR."],
    ];
    for (let i = 0; i < pts.length; i++) {
      const y = 1.75 + i * 1.45;
      await iconCircle(s, pts[i][0], 0.6, y, 0.62, HEX.greenSoft, "1E8A55");
      s.addText(pts[i][1], { x: 1.42, y: y - 0.02, w: 3.3, h: 0.35, fontSize: 16, bold: true, color: HEX.ink, margin: 0, isTextBox: true });
      s.addText(pts[i][2], { x: 1.42, y: y + 0.36, w: 3.3, h: 0.8, fontSize: 14, color: HEX.slate, margin: 0, valign: "top", isTextBox: true });
    }
    s.addNotes(
      "Preventive maintenance is planned once and repeats itself. On the day, the machine, its station and the boards show that a PM is due; technicians start it, tick the checklist and close it, and Karios schedules the next occurrence automatically. Planned maintenance time is kept separate, so it never counts as a breakdown.",
    );
  }

  // ================================================================ 13 · measure
  pres.addSection({ title: "Results" });
  {
    const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Results" });
    kicker(s, "Step 6 · Measure");
    s.addText("The figures management asks for, without a spreadsheet", { placeholder: "title" });
    shot(s, "executive", 0.6, 1.65, 7.9, { alt: "Executive portal" });
    const kpis = [
      ["MTTA", "Time to acknowledge"],
      ["MTTR", "Time to repair"],
      ["MTBF", "Time between failures"],
      ["Availability", "Per machine, line and plant"],
      ["Response rate", "Per technician"],
      ["Daily report", "PDF, ready for the morning meeting"],
    ];
    for (let i = 0; i < kpis.length; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 8.85 + col * 1.98;
      const y = 1.65 + row * 1.25;
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w: 1.88, h: 1.1, rectRadius: 0.05, fill: { color: HEX.bg }, line: { color: HEX.bg }, objectName: `kpi-${i}` });
      s.addText(kpis[i][0], { x: x + 0.15, y: y + 0.14, w: 1.6, h: 0.35, fontSize: 15, bold: true, color: HEX.blue, margin: 0, isTextBox: true });
      s.addText(kpis[i][1], { x: x + 0.15, y: y + 0.5, w: 1.62, h: 0.55, fontSize: 11, color: HEX.slate, margin: 0, valign: "top", isTextBox: true });
    }
    s.addText("Read-only executive access: plant directors follow results without touching operations.", {
      x: 8.85, y: 5.5, w: 3.88, h: 0.8, fontSize: 12, color: HEX.slate, margin: 0, valign: "top", isTextBox: true,
    });
    s.addNotes(
      "Everything that happened on the floor becomes indicators automatically: time to acknowledge, time to repair, time between failures, availability, and each technician's response rate. The plant director gets a read-only executive view and a daily PDF report, with no spreadsheet work.",
    );
  }

  // ================================================================ 14 · field results
  {
    const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Results" });
    kicker(s, "In production");
    s.addText("Already running every day in a 50-machine steel plant", { placeholder: "title" });
    const stats = [
      ["1,281", "breakdowns handled through Karios in four months"],
      ["11.6 min", "median time to acknowledge in November"],
      ["–33%", "median acknowledgment time, July to November"],
    ];
    for (let i = 0; i < stats.length; i++) {
      const y = 1.75 + i * 1.5;
      s.addText(stats[i][0], { x: 0.6, y, w: 4.2, h: 0.75, fontSize: 40, bold: true, color: i === 2 ? "1E8A55" : HEX.ink, margin: 0, isTextBox: true });
      s.addText(stats[i][1], { x: 0.6, y: y + 0.75, w: 4.2, h: 0.5, fontSize: 14, color: HEX.slate, margin: 0, valign: "top", isTextBox: true });
    }
    s.addChart(pres.charts.BAR, [{ name: "Median minutes to acknowledge", labels: ["Jul", "Aug", "Sep", "Oct", "Nov"], values: [17.2, 15.3, 22.5, 14.8, 11.6] }], {
      x: 5.3, y: 1.65, w: 7.43, h: 4.6,
      barDir: "col",
      chartColors: ["0B6E8A"],
      showTitle: true,
      title: "Median time to acknowledge (minutes)",
      titleFontSize: 14,
      titleColor: HEX.ink,
      titleFontFace: "+mn-lt",
      showValue: true,
      dataLabelPosition: "outEnd",
      dataLabelFontSize: 12,
      dataLabelColor: HEX.ink,
      dataLabelFontFace: "+mn-lt",
      dataLabelFormatCode: "0.0",
      catAxisLabelColor: HEX.slate,
      catAxisLabelFontSize: 12,
      catAxisLabelFontFace: "+mn-lt",
      valAxisHidden: true,
      valGridLine: { color: "E6EAEE", size: 0.5 },
      catGridLine: { style: "none" },
      valAxisMinVal: 0,
      valAxisMaxVal: 25,
      showLegend: false,
      barGapWidthPct: 70,
    });
    s.addText("Steel processing plant, July to November 2026. Monthly median of every breakdown acknowledged through Karios.", {
      x: 5.3, y: 6.3, w: 7.43, h: 0.35, fontSize: 10, color: HEX.muted, margin: 0, isTextBox: true,
    });
    s.addNotes(
      "This is not a mock-up: Karios has been running in production in a 50-machine steel plant. Over four months it handled 1,281 breakdowns, and the median time for a technician to acknowledge a breakdown came down to 11.6 minutes in November. Compare that with the hour of phone calls on the first slide. September went up while new machines and stations were being added, then response time kept improving as the team adopted the tool.",
    );
  }

  // ================================================================ 15 · platform
  pres.addSection({ title: "Deployment" });
  {
    const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Deployment" });
    kicker(s, "Platform");
    s.addText("Built for the shop floor, and for your IT department", { placeholder: "title" });
    const cards = [
      ["LuMonitor", "Any device", "Browser on tablets, phones, PCs and wall TVs. Nothing to install."],
      ["LuUsers", "A view for every role", "Operator stations, technicians, supervisors, plant directors."],
      ["LuBuilding2", "Multi-site ready", "Each company and plant is fully isolated, with its own time zone."],
      ["LuShieldCheck", "Secure cloud", "Encrypted access, PIN-locked devices, per-role permissions."],
      ["LuFactory", "Fits your plant", "Your machine categories, areas, shifts and preventive plans."],
      ["LuDownload", "Your data stays yours", "Export to CSV and Google Sheets at any time."],
    ];
    const w = 3.88;
    const h = 2.05;
    for (let i = 0; i < cards.length; i++) {
      const x = 0.6 + (i % 3) * (w + 0.245);
      const y = 1.75 + Math.floor(i / 3) * (h + 0.3);
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.06, fill: { color: HEX.bg }, line: { color: HEX.bg }, objectName: `card-${i}` });
      await iconCircle(s, cards[i][0], x + 0.3, y + 0.3, 0.6, "FFFFFF", HEX.blue);
      s.addText(cards[i][1], { x: x + 0.3, y: y + 1.0, w: w - 0.6, h: 0.35, fontSize: 16, bold: true, color: HEX.ink, margin: 0, isTextBox: true });
      s.addText(cards[i][2], { x: x + 0.3, y: y + 1.38, w: w - 0.6, h: 0.6, fontSize: 13, color: HEX.slate, margin: 0, valign: "top", isTextBox: true });
    }
    s.addNotes(
      "The questions IT will ask: Karios runs in the browser, so there is no hardware and nothing to install; any tablet, phone or TV works. Every company and plant is isolated from the others, devices on the floor are locked with PINs, and access depends on the role. Customer data can be exported at any time.",
    );
  }

  // ================================================================ 16 · rollout
  {
    const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Deployment" });
    kicker(s, "Getting started");
    s.addText("From signature to measured results in 30 days", { placeholder: "title" });
    const phases = [
      ["Week 1", "Set up", "Machines, stations, technicians and shifts entered. Baseline response time recorded.", HEX.blue],
      ["Week 2", "Pilot line", "One line goes live. 15-minute training per role, on the floor.", HEX.blue],
      ["Weeks 3–4", "Whole plant", "All machines and teams. Preventive plans and work orders loaded.", HEX.blue],
      ["Day 30", "Review", "Acknowledgment time measured against the baseline. Savings in dollars.", "1E8A55"],
    ];
    const w = 2.83;
    const gap = 0.27;
    s.addShape(pres.shapes.LINE, { x: 0.75, y: 2.15, w: 11.8, h: 0, line: { color: HEX.line, width: 2 } });
    for (let i = 0; i < phases.length; i++) {
      const [when, name, desc, c] = phases[i];
      const x = 0.6 + i * (w + gap);
      s.addShape(pres.shapes.OVAL, { x: x + 0.05, y: 2.0, w: 0.3, h: 0.3, fill: { color: c }, line: { color: "FFFFFF", width: 2 }, objectName: `phase-dot-${i}` });
      s.addText(when.toUpperCase(), { x, y: 2.5, w, h: 0.3, fontSize: 11, bold: true, charSpacing: 1.5, color: c, margin: 0, isTextBox: true });
      s.addText(name, { x, y: 2.82, w, h: 0.45, fontSize: 20, bold: true, color: HEX.ink, margin: 0, isTextBox: true });
      s.addText(desc, { x, y: 3.35, w: w - 0.1, h: 1.3, fontSize: 14, color: HEX.slate, margin: 0, valign: "top", isTextBox: true });
    }
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.6, y: 5.0, w: 12.13, h: 1.2, rectRadius: 0.06, fill: { color: HEX.greenSoft }, line: { color: HEX.greenSoft }, objectName: "commitment" });
    await iconCircle(s, "LuCircleCheck", 0.9, 5.25, 0.7, "FFFFFF", "1E8A55");
    s.addText([
      { text: "Our commitment: ", options: { bold: true, color: "1E8A55" } },
      { text: "acknowledgment time cut by more than 50% on the pilot scope, measured against your own baseline.", options: { color: HEX.ink } },
    ], { x: 1.85, y: 5.0, w: 10.6, h: 1.2, fontSize: 17, margin: 0, valign: "middle", isTextBox: true });
    s.addNotes(
      "Make the next step concrete. Week one we load their machines, stations and technicians and record today's response time as the baseline. Week two, one pilot line. Weeks three and four, the whole plant. At day thirty we sit down with the numbers: acknowledgment time before and after, translated into dollars with their own cost of downtime.",
    );
  }

  // ================================================================ 17 · closing
  pres.addSection({ title: "Closing" });
  {
    const s = pres.addSlide({ masterName: "DARK", sectionTitle: "Closing" });
    s.addImage({ data: markLight.data, x: 0.8, y: 0.75, h: 0.62, w: 0.62 * markLight.ratio, objectName: "logo-mark" });
    s.addImage({ path: wordLight, x: 0.8 + 0.62 * markLight.ratio + 0.15, y: 0.86, h: 0.38, w: 0.38 * wordRatio, objectName: "logo-word" });
    s.addText("Half the waiting.\nSame team, same machines.", {
      x: 0.8, y: 2.2, w: 8.5, h: 1.9, fontSize: 40, bold: true, color: "FFFFFF", margin: 0, valign: "top", isTextBox: true,
    });
    s.addText("Next step: a 30-day pilot on one production line, measured against your current response time.", {
      x: 0.8, y: 4.35, w: 7.6, h: 0.9, fontSize: 18, color: HEX.barText, margin: 0, valign: "top", isTextBox: true,
    });
    const stats = [["–50%", "time to acknowledge"], ["$1.15M", "recovered per year*"], ["30 days", "to measured results"]];
    stats.forEach(([v, l], i) => {
      const x = 0.8 + i * 3.0;
      s.addText(v, { x, y: 5.55, w: 2.8, h: 0.6, fontSize: 28, bold: true, color: "FFFFFF", margin: 0, isTextBox: true });
      s.addText(l, { x, y: 6.15, w: 2.8, h: 0.35, fontSize: 12, color: HEX.barText, margin: 0, isTextBox: true });
    });
    s.addText("* Illustrative plant: $1,000 per downtime hour, 10 downtime hours per day, 230 production days.", {
      x: 0.8, y: 6.85, w: 9, h: 0.3, fontSize: 9, color: HEX.muted, margin: 0, isTextBox: true,
    });
    [HEX.red, HEX.amber, HEX.green].forEach((c, i) =>
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 10.6, y: 1.9 + i * 1.25, w: 1.5, h: 1.05, rectRadius: 0.12, fill: { color: c }, line: { color: c }, objectName: `closing-light-${i}` }),
    );
    s.addNotes(
      "Close on the ask, not on the features. Same team, same machines: Karios removes the waiting. Propose the 30-day pilot on one line, measured against their own baseline, then open the floor for questions and a live demo.",
    );
  }

  await pres.writeFile({ fileName: OUT });
  const { applyTheme } = require(process.env.APPLY_THEME);
  await applyTheme(OUT, THEME);
  console.log("wrote", OUT);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
