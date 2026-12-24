# How to use NextBay

- [Judges: the 3-minute demo](#judges-the-3-minute-demo)
- [Factory: get a part](#factory-get-a-part)
- [Supplier: answer a request](#supplier-answer-a-request)
- [Join as a real company](#join-as-a-real-company)
- [If something goes wrong](#if-something-goes-wrong)

What each feature is for is explained in [FEATURES.md](FEATURES.md).

## Judges: the 3-minute demo

Open **https://next-bay-og.vercel.app/demo**. You do not need an account.

You play both sides on one screen: the factory with a stopped machine, and its suppliers. On a phone, the suppliers are below the factory. The companies are samples, but the matching is real. The demo is yours alone and is deleted after 24 hours.

### 1. A part nobody lists (1 minute)

1. On the factory side, click **NTN 6205LLU bearing**.
2. Look at **Same stock lists, two searches**. Plain text search finds 0. NextBay finds 2 that fit and 1 to check first, each with reasons.
3. Click **Ask suppliers**.
4. On the supplier side, stay on **Shree Ganesh Bearings**. Enter a price, such as 450, and click **Yes, I have it**.
5. On the factory side, click **Accept & get pickup code**.
6. Type that code on the supplier side and click **Hand over**.
7. On the factory side, click **Line running**. You see what the breakdown saved, compared with waiting one day.

### 2. A look-alike that would not fit (30 seconds)

1. Click **Start another breakdown**, then **LC1D25 contactor, 230 V**.
2. NextBay offers a Siemens contactor as a Substitute.
3. Under **Looks similar, but will not fit**, it refuses a contactor with the same part number, because its coil is 24 V DC.
4. Click **Cancel request**.

### 3. A request that is too vague (30 seconds)

1. Click **"6205 bearing"**.
2. NextBay asks which sealing the bearing has. Choose **2RS** and watch the results change.
3. Click **Cancel request**.

### 4. The full app (1 minute)

Click **Open the full app**. You continue as the sample factory.

- **Spare risk:** critical parts that nobody nearby shares.
- **Line Down:** the full request screen, with voice and photo input and a map.
- **Loans:** what was bought or borrowed.

To see the dealer's app, sign out and choose **Dealer Demo** on the login page. This starts a new set of sample companies.

## Factory: get a part

1. Open **Line Down** and tap the big button. The downtime clock starts.
2. Type the part, tap **Speak**, or choose **Photo of Part / Plate**. For a photo, make sure the marking is readable.
3. Check **NextBay read this as**. If NextBay asks a question, answer it. Choose **Not sure** if you do not know.
4. Fill in the quantity, the machine and your usual wait. The usual wait is optional and is used only to work out what you saved.
5. Tap **Find Nearby Holders** and read the reason under each match.
6. Untick any supplier you do not want to ask, then tap **Ask suppliers**. If there is no yes in 5 minutes, NextBay asks more by itself.
7. When a supplier says yes, tap **Accept & get pickup code**. You now see the company's name, address and phone number.
8. At the counter, tell them the code. Do not share it before you have seen the part.
9. After fitting the part, open **Handover** and tap one of these:

| Button | Use it when |
| :-- | :-- |
| **Line Running** | The part worked |
| **It did not fit** | The part was wrong. Return it, then search again |
| **Solved Another Way** | You fixed the machine without this part |

If you took the part, it now appears under **Loans** until it is returned or paid for.

**Before a breakdown:** open **Spare risk**, add the parts you cannot run without, and stock the ones marked **Nobody nearby**.

## Supplier: answer a request

### Set up once

1. Open **My Stock**. Tap **Scan Register** to photograph a paper register, **Import CSV / Excel** to upload a file, or **Add** to enter one part.
2. Check each line, then save. Lines marked in amber need a closer look.
3. New parts are private. Turn on sharing for the parts others may see, or tap **Share All**.
4. Tap the message icon in the menu, then **Connect Telegram Bot**. Choose English, Hindi or Marathi for your alerts. The link works once and lasts 15 minutes.

### When a request arrives

1. Open **Incoming**, or the alert in Telegram.
2. **Check your shelf first.** Read the reasons if the part is not an exact match.
3. Tap **Yes, Available**, choose **Sell** or **Lend**, give the price or number of days, and tap **Send offer**. Otherwise tap **No**, so the factory does not wait.
4. If your offer is accepted, keep the part aside.
5. When the buyer arrives, ask for their 4-digit code. Enter it under **Handover**, or send `/verify 1234` to the Telegram bot.
6. When the part comes back or you are paid, open **Loans**, choose **Lent**, and confirm it.

Telegram commands: `/alerts` shows open requests, `/status` shows your active requests and handovers, `/verify` confirms a pickup code and `/language` changes the alert language.

## Join as a real company

1. Tap **Sign Up** and choose factory or dealer.
2. Enter your business details, and your GSTIN, Udyam or licence number. You can add the document as a PDF, JPG or PNG up to 5 MB.
3. Enter the address as printed on your registration. NextBay uses it to find suppliers near you.
4. Wait for approval. An admin checks every company. Tap **Check status** to see if you are approved.
5. If you are denied, you see the reason. After 7 days you can correct your details, name and address included, and send them again. You can do this once.

### For the admin

Sign in at `/admin/login`. Pick a company, read the checks and the document, then tap **Approve** or **Deny**. A denial needs a reason, which the company sees. If the address was not found, tap **Set on the map** first. **Deny** also works on an approved company and stops everything it has open.

## If something goes wrong

| Problem | What to do |
| :-- | :-- |
| The first page or demo is slow to start | Wait up to a minute. The free server sleeps when nobody uses it |
| No supplier matches | Check the part number, or tap **Ask nearby dealers anyway** |
| The code is locked or lost | The buyer opens **Handover** and taps **Generate new code** |
| **Speak** is missing or does not work | Not every browser supports it. Try Chrome and allow the microphone, or type the part |
| The photo could not be read | Take it straight on, in good light, or type the part |
| The part was wrong or damaged | Open **Loans** and tap **Dispute**. One side suggests a settlement and the other accepts it |
| Telegram cannot be connected in the demo | This is on purpose, so the demo never messages a real person |
