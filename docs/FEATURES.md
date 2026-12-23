# NextBay features

When a machine stops because a part is missing, NextBay helps the factory find that part in a nearby factory or dealer shop, borrow or buy it, and collect it safely.

To try it yourself, follow [HOW_TO_USE.md](HOW_TO_USE.md).

## In one minute

1. A factory names the part it needs.
2. NextBay checks which nearby parts really fit, and says why.
3. It asks suppliers, and keeps asking until someone says yes or nobody is left.
4. The factory accepts an offer and gets a 4-digit pickup code.
5. The supplier enters the code at the counter, and the part changes hands.

**What makes it different:** an ordinary search compares words. NextBay compares the facts that decide whether a part fits. A search for `NTN 6205LLU` finds nothing in a list that says `SKF 6205-2RS1`, although both are sealed bearings of the same size. The opposite mistake is worse: two contactors can both say `LC1D25` and have different coils.

## Finding the right part

| Feature | What it does | Why it matters |
| :-- | :-- | :-- |
| Four match levels | Marks each part **Exact**, **Equivalent**, **Substitute** or **Check first** | The factory knows what it is getting before anyone travels |
| Reasons | Lists what is the same and what differs, such as sealing or coil voltage | No hidden score to trust |
| Look-alikes refused | Shows similar parts that will not fit, with the reason | A wrong part costs a second trip |
| One question | Asks for a missing fact when the answer changes the result | "6205 bearing" is not enough to choose safely |
| Type, speak or photograph | Reads the part from text, voice or a photo of its marking | Useful with a machine down and dirty hands |
| Own shelf first | Says if your own list already has the part | The quickest part is the one you own |

The four levels:

| Level | Meaning | Example, when you need a sealed SKF 6205 |
| :-- | :-- | :-- |
| Exact | Same part, same rating | SKF 6205-2RS |
| Equivalent | Same size, other maker | FAG 6205-2RS |
| Substitute | Differs in something, and NextBay says what | SKF 6205-ZZ, with metal shields instead of rubber seals |
| Check first | A detail is missing | "6205 bearing", sealing not stated |

Fixed rules decide the match, not AI. AI only helps to read photos and messy part names. Swaps between makers use facts with a source link, plus what companies report after fitting a part.

## Getting an answer

- **Asks in rounds.** The four best suppliers are suggested first, and the factory can change the choice. If there is no yes in 5 minutes, or everyone asked has said no, NextBay asks more.
- **Looks further.** Suppliers within 50 km come first, then 100 km, then 200 km. After that it asks nearby dealers who do not list the part, because many shelves are not fully listed.
- **Works with the browser closed.** The rounds run on the server, for up to 12 hours.
- **Says when nobody is left.** The factory sees that everyone has been asked, with links to buy the part new.
- **Clear order.** Suppliers are listed by expected minutes until the part is in your hands: usual reply time, the drive, the chance of a yes and the chance that it fits.
- **Telegram alerts.** Suppliers can answer Yes, Only some or No, and give a price or loan, without opening the app. Alerts come in English, Hindi or Marathi.
- **No can become Yes.** A supplier who finds the part later can change the answer.

## Collecting and settling

- **Pickup code.** Only the buyer gets the 4-digit code. The supplier enters it to confirm the handover. Three wrong tries lock it, and the buyer can then create a new one.
- **Sell or lend.** A supplier can name a price, agree it at pickup, or lend the part for a number of days.
- **"It did not fit."** The factory can say so. The next company is then warned about that swap.
- **What it saved.** NextBay shows rupees saved only if the factory gave its usual wait: usual wait, minus this downtime, times its own hourly cost.
- **Loans.** Borrowed parts are tracked with due dates and reminders. Only the company that gave the part can confirm its return or payment.
- **Problems.** Either side can report a problem. One suggests a settlement and the other accepts it. NextBay does not judge or hold money.
- **Trust score and credits.** Returning or paying on time raises the trust score. Being late lowers it.

## Planning ahead

- **Spare risk.** A factory lists the parts it cannot run without. NextBay shows which ones nobody nearby shares, or only one company does. It counts shared stock; it does not predict failures.
- **Stock list.** Add parts by hand, from a CSV or Excel file, or from a photo of the paper register. You check each line before it is saved.
- **Overview and Monitor.** A 3D map of the area, open requests, and the reasons behind the supplier order. Buildings and streets are illustrative.

## Privacy and safety

- Stock is private until its owner shares it.
- Buyers see "Dealer A" and a rough position. Names, phone numbers and exact places appear only after that supplier says yes.
- A factory that is asked for help does not see who is asking until it says yes. Dealers and repair shops do see the name.
- Every new company is checked by an admin before it can join. It needs a place on the map and a registration number that no other approved company uses.
- If a company loses its approval, its requests, offers and pending pickups stop at once, and the other side's search goes on without it.
- The app works in English and Hindi, in light and dark themes, and on phones.

## Does the matching work?

We tested it on 162 pairs of part names.

| | Plain text search | Our earlier version | NextBay now |
| :-- | :-: | :-: | :-: |
| Wrongly called Exact or Equivalent | 4 of 11 | 27 of 43 | **0 of 40** |
| Wrong part offered as usable | 0 of 77 | 17 of 77 | **0 of 77** |
| Fitting part found | 10 of 64 | 33 of 64 | **62 of 64** |

**We wrote these pairs ourselves, so they are not field data.** Expect lower scores on real registers. Anyone can repeat the test with `yarn --cwd server benchmark`.

## What it does not do yet

- No factory or dealer has used NextBay in a real breakdown. The plan for that is in [ROLLOUT.md](ROLLOUT.md).
- In a simulation, our supplier order was not faster than asking the nearest first (median 34 against 33 minutes). It saved a few wasted trips.
- NextBay does not know how many parts are on a shelf. The supplier checks before saying yes.
- A substitute is never approved by NextBay. The person fitting the part decides.
- Payments happen outside NextBay.
- The Hindi and Marathi alerts still need a check by a native speaker.
- WhatsApp alerts, phone calls and GST registry checks are planned, not built.
