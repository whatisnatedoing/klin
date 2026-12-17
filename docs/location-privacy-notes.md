# Where we are: what the website privacy policy must say

For whoever edits the policy (the website is not changed by the app work). Keep in step with `LOCATION_CONSENT_VERSION` in `apps/mobile/features/location/state.ts`; a change in wording here means a new version, which asks people again.

**What is collected.** Precise location (latitude, longitude, accuracy) from the phone, only while Klin is open and only after both partners have agreed. Nothing is collected in the background. Also: the person's consent record, and whether each partner's switch is on.

**Why, and the legal basis.** To show a partner where you are. Basis: consent (UK/EU GDPR Art. 6(1)(a) and, for the app permission, the system prompt), recorded as consent kind `location`. Withdrawing it, or switching off, stops sharing at once.

**Who sees it.** Only the other person in your space, only while both are sharing, and never anyone else. Klin staff do not use it. It is never sent to analytics or crash reporting.

**How long.** Only the latest position is kept, one per person, overwritten. No history. Hidden after 12 hours without an update and then deleted. Deleted at once when you stop sharing (your partner's stored position is deleted too, because nobody can see anybody unless both are on), when either of you leaves the space or a deletion is requested, and with the account. The 30-day read-only window keeps no location.

**Processors.** Supabase (stores the position). Map picture: Apple Maps on iPhone and Google Maps on Android; the map provider sees the area shown on screen and the device's technical data, not who you are in Klin. Add both to the providers list.

**Rights.** Withdraw consent in the app (Where we are, Withdraw my consent) or turn sharing off; access and erasure through the usual account routes.

**Do not claim** "end-to-end encrypted" or that location is "never stored"; say it is kept only as above. Say that updates happen while the app is open, not that tracking is continuous.
