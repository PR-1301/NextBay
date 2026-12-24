/**
 * Sourced facts the compatibility rules rely on. Every table names where it comes from.
 * If a rating or code is not listed here, the matcher says "check first" instead of guessing.
 */

export const SOURCES = {
  skf: {
    title: "SKF designation system, deep groove ball bearings",
    url: "https://www.skf.com/us/products/rolling-bearings/ball-bearings/deep-groove-ball-bearings/designation-system",
  },
  suffix: {
    title: "Bearing suffix cross reference (ZZ, 2RS, DDU, LLU, C3)",
    url: "https://www.fuli-bearings.com/products/bearing-cross-reference/bearing-suffix-cross-reference/",
  },
  tesysCoil: {
    title: "Schneider Electric FAQ FA105276, TeSys D coil voltage codes",
    url: "https://www.se.com/us/en/faqs/FA105276/",
  },
  siemens2025: {
    title: "Siemens data sheet 3RT2025-1AP00 (17 A AC-3)",
    url: "https://www.mouser.com/datasheet/2/1412/3RT20251AP00_datasheet_en-3288531.pdf",
  },
  siemens2026: {
    title: "Siemens data sheet 3RT2026-1AP04 (25 A AC-3)",
    url: "https://docs.rs-online.com/0c31/A700000006979319.pdf",
  },
  mnx: {
    title: "L&T MNX power contactors catalogue",
    url: "https://mittalmachinery.in/downloads/products/L_T_SWITCHGEAR/CONTACTORS.pdf",
  },
  seal: {
    title: "NBR, HNBR or FKM rotary shaft seals",
    url: "https://eurobearing.eu/nbr-hnbr-fkm-rotary-shaft-seals-lip-elastomer-selection/",
  },
};

/** Schneider TeSys D coil suffix -> [volts, supply]. Source: SOURCES.tesysCoil */
export const TESYS_COIL = {
  B7: [24, "ac"], C7: [32, "ac"], CC7: [36, "ac"], D7: [42, "ac"], E7: [48, "ac"], EE7: [60, "ac"],
  F7: [110, "ac"], FE7: [115, "ac"], G7: [120, "ac"], M7: [220, "ac"], P7: [230, "ac"], U7: [240, "ac"],
  Q7: [380, "ac"], V7: [400, "ac"], N7: [415, "ac"], R7: [440, "ac"], T7: [480, "ac"],
  JD: [12, "dc"], BD: [24, "dc"], CD: [36, "dc"], ED: [48, "dc"], ND: [60, "dc"], SD: [72, "dc"],
  FD: [110, "dc"], GD: [125, "dc"], MD: [220, "dc"], UD: [250, "dc"],
  JL: [12, "dc"], BL: [24, "dc"], EL: [48, "dc"], SL: [72, "dc"], FL: [110, "dc"], ML: [220, "dc"], UL: [250, "dc"],
};

/** Siemens 3RT2 coil codes, only those read from a data sheet. */
export const SIEMENS_COIL = {
  AB0: [24, "ac"], AF0: [110, "ac"], AP0: [230, "ac"], AL2: [230, "ac"], AV0: [400, "ac"], BB4: [24, "dc"],
};

/** Siemens 3RT2 AC-3 current at 400 V, only the frames read from a data sheet. */
export const SIEMENS_AMPS = { 2025: 17, 2026: 25 };

/** The number in these ranges is the AC-3 current. */
export const TESYS_AMPS = [9, 12, 18, 25, 32, 38, 40, 50, 65, 80, 95, 115, 150];
export const MNX_AMPS = [9, 12, 18, 22, 25, 32, 40, 50, 70, 80];

/**
 * Starting edges of the compatibility graph. Loaded into part_links at start-up; confirmed swaps
 * between companies add to the same table. "fits_if" always carries its condition.
 */
const CONTACTOR_CONDITION = "Same coil supply. The body differs: check mounting, terminals and overload relay.";
const pair = (a, b, source) => ({
  category: "Contactor",
  codeA: a,
  codeB: b,
  relation: "fits_if",
  condition: CONTACTOR_CONDITION,
  sourceTitle: source.title,
  sourceUrl: source.url,
});
export const SEED_LINKS = [
  pair("LC1D09", "MNX9", SOURCES.mnx),
  pair("LC1D12", "MNX12", SOURCES.mnx),
  pair("LC1D18", "MNX18", SOURCES.mnx),
  pair("LC1D25", "MNX25", SOURCES.mnx),
  pair("LC1D32", "MNX32", SOURCES.mnx),
  pair("LC1D25", "3RT2026", SOURCES.siemens2026),
  pair("3RT2026", "MNX25", SOURCES.siemens2026),
];
