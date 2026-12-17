# The assistant: what the website privacy policy must say

For whoever edits the policy (the website is not changed by the app work). The feature is "the assistant" (help finding the words). The backend is built and tested; the screens are not yet. Wording below is a guide to the facts, not final legal text: counsel should review.

**What is collected.** What the person types to the assistant; the assistant's replies; anything they choose to attach to a message (one to three of their own diary entries, memories or letters, cut to the first 1,500 characters each), kept next to the message so they can see what was shared; the time; a daily count of messages and token counts for cost and the daily limit. Nothing else is read. The assistant never reads chat messages, mood notes, the partner's items, or anything the person did not type or attach.

**Why, and the legal basis.** To give the help the person asks for. Basis: consent (UK/EU GDPR Art. 6(1)(a)), given by switching the assistant on (`record_consent('ai')`), withdrawn by switching it off. The assistant is off until switched on.

**Who sees it.** Only the person. Their partner cannot see that they use it or anything in it. There is no admin screen and no API path for Klin staff: the server key has no access to the tables. Be precise: someone holding the hosting database login could technically read any table, which is true of every service; do not claim "nobody at Klin can ever see it". Chats are not sent to analytics or crash reporting, and nothing the person writes or is told appears in any log.

**Processor: OpenAI.** The text of the current message, any attached items and up to the last twelve turns of that chat are sent to OpenAI's API to write the reply, with storage turned off (`store: false`). No name, email, account id or partner detail is sent. Say that OpenAI processes it for Klin and that its terms apply. Do **not** state that OpenAI keeps nothing, deletes at once, or never trains on it until the owner has verified OpenAI's current API terms and signed its data processing addendum; do say "we ask OpenAI not to store it" until then. OpenAI is outside the UK/EEA: name the transfer safeguard once chosen. Other processors for this feature: Supabase (stores the chats).

**How long.** Until the person deletes a conversation or all of them (one tap, really deleted, takes effect at once in Klin); until the account is purged (the assistant switches off the moment deletion is requested, and chats go with the account when the purge runs after the grace period). Leaving a space does not delete chats, because they were never shared; the person can delete them. Withdrawing consent switches the assistant off and leaves history visible and deletable. Daily counts older than about 35 days are removed. Copies that OpenAI holds under its own terms are not under Klin's control: say so.

**Limits and safety.** A daily limit by plan (read it from `plan_limits`). The assistant is not a therapist, counsellor, doctor or lawyer and says so. If a message looks like it may involve self-harm or danger, it is not sent to OpenAI: the app shows a fixed, kind message pointing to someone they trust, emergency numbers and a helpline directory. This is a keyword backstop, not monitoring or detection: it misses things. Do not describe it as crisis support.

**Accuracy.** Replies are written by an AI model, may be wrong, and are suggestions only. The person sends anything to their partner themselves.

**Rights.** Delete in the app at any time; withdraw consent in Privacy settings; access and erasure through the usual account routes.

**Age.** 18 and over, as for the whole app.

**Do not claim** that the assistant is private "from everyone", "encrypted so nobody can read it", "anonymous", "never leaves your phone", "doesn't use your data", that it "monitors your wellbeing", gives therapy, advice from a professional, or knows the relationship. It only knows what is typed or attached.
