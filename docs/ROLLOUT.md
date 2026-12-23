# Rolling NextBay out in one industrial area

NextBay is a prototype. Nothing here has been tried with a real cluster yet, and no number below is a result.

## Start with one part family in one estate

An exchange is empty until enough companies share stock. So start narrow: bearings, belts and contactors, one estate, and dealers before factories. Dealers have the stock and a reason to answer.

| Step | Do | Move on when |
| :-- | :-- | :-- |
| 1. Listen | Run the interviews in [INTERVIEWS.md](INTERVIEWS.md) | You can describe the last breakdown of at least 10 factories |
| 2. Seed | Visit dealers, photograph their registers together, connect Telegram on the spot | A factory's usual critical parts show at least one supplier on the Spare risk page |
| 3. Pilot | Invite factories within the same estate | Suppliers answer most alerts without being phoned |
| 4. Widen | Add the next part family or estate | The numbers below hold for a month |

Agree your own targets with the pilot companies before step 3, and write them down first.

## What to measure

NextBay already records these. Demo companies are never counted.

- Minutes from Line Down to the first Yes, and to the part being collected.
- Share of alerts answered, and share answered Yes.
- Share of collected parts that did not fit. This one matters most: a wrong part costs a second trip.
- Requests where everyone was asked and nobody had the part.
- Money saved, only where the company gave its usual wait. NextBay does not guess it.

## Before real companies use it

- **Marathi and Hindi alerts:** have a native speaker who works with spare parts read every message in `server/src/services/telegramText.js`. Nobody has done this yet.
- **Compatibility facts:** `server/src/services/partFacts.js` holds only facts with a source link. Ask a maintenance engineer to check them, and add local swaps only with a source.
- **Substitutes:** the person fitting the part decides. NextBay states the difference; it does not approve a swap.
- **Privacy:** company names, addresses and exact positions stay hidden until a supplier says yes. Tell suppliers this in the first visit.
- **Disputes:** NextBay records the problem and what both sides agree. It does not judge or hold money.

## Planned, not built

These cost money or need business verification, so they are left out of the prototype:

- WhatsApp alerts (WhatsApp Business API).
- A phone call when an urgent alert is not seen.
- Company details read straight from the GST registry.
