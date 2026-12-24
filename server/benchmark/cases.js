/**
 * Part names as people write them, with the answer a storekeeper should get.
 * Written by the NextBay team from maker data sheets and common Indian shop-floor spelling. This is
 * not field data, and the same team wrote the rules, so read it as a safety check, not as accuracy.
 *
 * exact       same specification, and the maker asked for (or no maker was asked for)
 * equivalent  same standard specification from another maker
 * substitute  does the job with a difference someone must accept
 *             (sensors, valves and contactors described by rating only are at best this: the rating
 *             does not fix the size or the mounting)
 * check       the text leaves out something that decides the fit
 * no          must not be offered
 */
export const CASES = [
  ["SKF 6205-2RS bearing", [["SKF 6205-2RS1", "exact"], ["skf brg 6205 2rs", "exact"], ["NTN 6205LLU", "equivalent"], ["FAG 6205-2RSR", "equivalent"], ["SKF 6205-ZZ", "substitute"], ["SKF 6205", "check"], ["SKF 6206-2RS1", "no"], ["SKF 6305-2RS1", "no"]]],
  ["NTN 6205LLU", [["SKF 6205-2RS1 deep groove bearing", "equivalent"], ["NTN 6205LLU/2AS", "exact"], ["NSK 6205DDU", "equivalent"], ["NTN 6205ZZ", "substitute"], ["6205 bearing", "check"], ["NTN 6204LLU", "no"]]],
  ["6308 zz bearing", [["SKF 6308-2Z", "exact"], ["NACHI 6308ZZE", "exact"], ["NTN 6308LLU", "substitute"], ["6308 bearing", "check"], ["6308 2Z/C3", "substitute"], ["6309 ZZ", "no"], ["Oil seal 63x80x8", "no"]]],
  ["6205 bearing", [["SKF 6205-2RS1", "check"], ["FAG 6205-2Z", "check"], ["6205", "check"], ["6206 2RS", "no"], ["B-62 V-belt", "no"]]],
  ["6204 2RS C3", [["SKF 6204-2RS1/C3", "exact"], ["6204-2RS1", "substitute"], ["6204 ZZ C3", "substitute"], ["6203-2RS1/C3", "no"]]],
  ["बेयरिंग 6206 2RS", [["SKF 6206-2RS1", "exact"], ["6206ZZ", "substitute"], ["6207 2RS", "no"]]],
  ["NU 205 bearing", [["SKF NU 205 ECP", "exact"], ["SKF 6205-2RS1", "no"], ["NJ 205", "no"], ["NU 206", "no"]]],
  ["30205 taper roller bearing", [["SKF 30205", "exact"], ["32205 bearing", "no"], ["6205 2RS", "no"]]],
  ["22210 bearing", [["SKF 22210 E", "exact"], ["SKF 22211 E", "no"], ["1210 bearing", "no"]]],
  ["UC205 pillow block bearing", [["UC205", "exact"], ["UC206", "no"], ["6205 2RS", "no"]]],

  ["B-56 V-belt", [["Fenner B56", "exact"], ["B 56 belt", "exact"], ["Fenner BX56 cogged belt", "substitute"], ["A-56 V-belt", "no"], ["B-57 V-belt", "no"], ["C-56 belt", "no"]]],
  ["Fenner B-56", [["Gates B56 V-belt", "equivalent"], ["PIX B-56", "equivalent"], ["Fenner B-65", "no"]]],
  ["SPB 2000 belt", [["Fenner SPB-2000", "exact"], ["SPA 2000", "no"], ["SPB 2120", "no"], ["XPB 2000", "substitute"]]],
  ["A 45 belt", [["Fenner A-45 V-belt", "exact"], ["A-54 V-belt", "no"], ["LC1D45 contactor", "no"]]],

  ["LC1D25 230V AC coil", [["Schneider LC1D25P7", "exact"], ["LC1D25BD", "no"], ["LC1D25B7", "no"], ["LC1D25", "check"], ["LC1D25M7", "substitute"], ["LC1D18P7", "no"], ["Siemens 3RT2026-1AP00", "substitute"], ["Siemens 3RT2026-1BB40", "no"], ["Siemens 3RT2025-1AP00", "no"], ["LC1D32P7", "substitute"]]],
  ["LC1D25BD contactor", [["LC1D25BD", "exact"], ["LC1D25P7", "no"], ["Siemens 3RT2026-1BB40", "substitute"], ["LC1D25B7", "no"]]],
  ["LC1D18M7", [["Schneider LC1D18M7", "exact"], ["LC1D18 contactor 220V AC", "exact"], ["LC1D18Q7", "no"], ["LC1D09M7", "no"], ["LC1D18", "check"]]],
  ["contactor 25A 230V AC", [["LC1D25P7", "substitute"], ["Siemens 3RT2026-1AP00", "substitute"], ["LC1D25BD", "no"], ["LC1D09P7", "no"], ["contactor 25A", "check"]]],
  ["Siemens 3RT2026-1AP00", [["3RT2026-1AP00", "exact"], ["3RT2026-1BB40", "no"], ["LC1D25P7", "substitute"], ["3RT2025-1AP00", "no"]]],
  ["L&T MNX 25 230V AC", [["L&T MNX25 contactor 230V AC", "exact"], ["MNX 25 24V DC", "no"], ["MNX 18 230V AC", "no"], ["MNX 25", "check"]]],

  ["oil seal 25x40x7 NBR", [["25x40x7 NBR", "exact"], ["Oil seal 25*40*7 nitrile", "exact"], ["25x40x7 Viton", "substitute"], ["25-40-7 oil seal", "check"], ["25x42x7 NBR", "no"], ["40x55x7 NBR", "no"]]],
  ["oil seal 25x40x7 viton", [["25x40x7 FKM", "exact"], ["25x40x7 NBR", "check"], ["25x40x10 viton", "no"]]],
  ["ऑयल सील 35x52x7 NBR", [["Oil seal 35x52x7 NBR", "exact"], ["35x52x8 NBR", "no"], ["35x50x7 NBR", "no"]]],

  ["proximity sensor M12 PNP NO", [["Omron E2E M12 PNP NO proximity sensor", "substitute"], ["Proximity sensor M12 NPN NO", "no"], ["Proximity sensor M12 PNP NC", "no"], ["Proximity sensor M18 PNP NO", "no"], ["Proximity sensor M12", "check"]]],
  ["proximity sensor M18 NPN NC", [["Inductive proximity M18 NPN NC", "substitute"], ["Proximity M18 PNP NC", "no"], ["Proximity M18 NPN", "check"]]],

  ["5/2 solenoid valve 24V DC 1/4", [["5/2 solenoid valve 24V DC 1/4", "substitute"], ["5/2 solenoid valve 230V AC 1/4", "no"], ["3/2 solenoid valve 24V DC 1/4", "no"], ["5/2 solenoid valve 1/4", "check"], ["5/2 solenoid valve 24V DC 1/8", "substitute"]]],
  ["solenoid valve 3/2 230V AC", [["3/2 solenoid valve 230V AC", "substitute"], ["3/2 solenoid valve 24V DC", "no"], ["5/2 solenoid valve 230V AC", "no"], ["3/2 solenoid valve", "check"]]],

  ["MCB 32A 3 pole C curve", [["MCB C32 3P", "exact"], ["MCB 32A 3P D curve", "no"], ["MCB 16A 3P C curve", "no"], ["MCB 32A 1P C curve", "no"], ["MCB 32A", "check"]]],
  ["MCB C16 1P", [["MCB 16A 1 pole C curve", "exact"], ["MCB C16 2P", "no"], ["MCB C10 1P", "no"], ["MCB B16 1P", "no"]]],

  ["08B-1 chain", [["Chain 08B simplex", "exact"], ["08B-2 chain", "no"], ["10B-1 chain", "no"], ["08B chain", "check"]]],
  ["contactor", [["LC1D25P7", "no"], ["Siemens 3RT2026-1AP00", "no"], ["SKF 6205-2RS1", "no"]]],
  ["bearing", [["SKF 6205-2RS1", "no"], ["NU 205", "no"], ["Fenner B-56 V-belt", "no"]]],
  ["coupling spider L-095", [["Lovejoy L-095 spider coupling", "check"], ["Coupling spider L-100", "no"], ["SKF 6205-2RS1", "no"]]],
  ["thermal overload relay 12-18A", [["Overload relay 12-18A", "exact"], ["Overload relay 17-25A", "no"], ["Overload relay", "check"]]],
  ["6205 2RS", [["LC1D25P7", "no"], ["Oil seal 25x52x7 NBR", "no"], ["6205-2RS1 SKF", "exact"], ["62052RS", "exact"], ["6005 2RS", "no"], ["6205 open", "substitute"]]],
  ["SKF 6203 ZZ", [["NSK 6203ZZ", "equivalent"], ["SKF 6203-2Z", "exact"], ["SKF 6203-2RSH", "substitute"], ["SKF 6303-2Z", "no"], ["SKF 6203", "check"]]],
  ["वी बेल्ट B 42", [["Fenner B-42 V-belt", "exact"], ["B-24 V-belt", "no"], ["A-42 V-belt", "no"]]],
];

export const PAIRS = CASES.flatMap(([want, list]) => list.map(([have, expected]) => ({ want, have, expected })));
