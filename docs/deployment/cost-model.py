"""Klin early-stage operating cost model (estimates, not measurements).

Vendor rates read from vendor pages on 2026-11-13 (see integrations.md for sources and
which ones are unverified). Change ASSUMPTIONS and re-run:  python3 cost-model.py
"""

ASSUMPTIONS = dict(
    storage_gb_per_couple=2.0,   # average stored media per couple
    egress_gb_per_couple=2.0,    # monthly media egress per couple, before caching
    cached_share=0.5,            # share of egress served from CDN cache
    calling_share=0.30,          # couples who call in a month
    calls_per_month=8.7,         # per calling couple
    call_minutes=15,
    video_share=0.5,
    mb_per_video_call=200,       # downstream, both participants
    mb_per_audio_call=20,
    ai_user_share=0.15,
    ai_msgs_per_user=30,
    ai_cost_per_msg=0.0013,      # 2,000 in + 400 out tokens at gpt-5-mini rates (model deprecated)
    ai_margin=5,
    events_per_mau=300,
    plus_price=4.99,             # illustrative placeholder; pricing is configurable
)

# Compute add-on cost above the $10 Pro credit. These are guesses to be replaced by real load data.
COMPUTE_EXTRA = {500: 0, 5000: 50, 50000: 200}

POSTHOG_TIERS = [(1e6, 0), (2e6, 5e-5), (15e6, 3.43e-5), (50e6, 2.95e-5),
                 (100e6, 2.18e-5), (250e6, 1.5e-5), (float("inf"), 9e-6)]


def posthog(events):
    cost, prev = 0.0, 0.0
    for limit, rate in POSTHOG_TIERS:
        cost += max(0.0, min(events, limit) - prev) * rate
        prev = limit
        if events <= limit:
            break
    return cost


def model(couples, a=ASSUMPTIONS):
    users = 2 * couples

    # Supabase Pro: $25 + compute + PITR $100 + overage
    storage = couples * a["storage_gb_per_couple"]
    egress = couples * a["egress_gb_per_couple"]
    uncached, cached = egress * (1 - a["cached_share"]), egress * a["cached_share"]
    supabase = (25 + COMPUTE_EXTRA[couples] + 100
                + max(0, storage - 100) * 0.0213
                + max(0, uncached - 250) * 0.09 + max(0, cached - 250) * 0.03
                + max(0, users - 100_000) * 0.00325)

    # LiveKit
    calling = couples * a["calling_share"]
    minutes = calling * a["calls_per_month"] * a["call_minutes"] * 2
    gb = calling * a["calls_per_month"] * (a["video_share"] * a["mb_per_video_call"]
                                           + (1 - a["video_share"]) * a["mb_per_audio_call"]) / 1000
    if minutes <= 5_000 and gb <= 50:
        livekit = 0.0
    elif minutes <= 1_500_000 and gb <= 3_000:
        livekit = 50 + max(0, minutes - 150_000) * 0.0005 + max(0, gb - 250) * 0.12
    else:
        livekit = 500 + max(0, minutes - 1_500_000) * 0.0004 + max(0, gb - 3_000) * 0.10

    ai = users * a["ai_user_share"] * a["ai_msgs_per_user"] * a["ai_cost_per_msg"]

    lines = {
        "Supabase": supabase,
        "LiveKit": livekit,
        "OpenAI (reference rate)": ai,
        "PostHog": posthog(users * a["events_per_mau"]),
        "Sentry (Team, base only)": 29,
        "Vercel Pro (1 seat)": 20,
        "Expo EAS": 0 if couples <= 500 else 19,
    }
    total = sum(lines.values())
    with_margin = total - ai + ai * a["ai_margin"]
    net_per_sub = a["plus_price"] * 0.85 * 0.99  # 15% store commission, 1% RevenueCat
    return lines, total, with_margin, total / net_per_sub


if __name__ == "__main__":
    for label, couples in (("Launch", 500), ("Early growth", 5000), ("Scale", 50000)):
        lines, total, with_margin, subs = model(couples)
        print(f"\n== {label}: {couples:,} couples / {2 * couples:,} users")
        for k, v in lines.items():
            print(f"   {k:28s} ${v:9,.0f}")
        print(f"   {'TOTAL':28s} ${total:9,.0f}   (AI at x{ASSUMPTIONS['ai_margin']}: ${with_margin:,.0f})")
        print(f"   break-even Plus subscribers: {subs:,.0f} ({subs / couples * 100:.1f}% of couples)")

    half = dict(ASSUMPTIONS, storage_gb_per_couple=1.0, egress_gb_per_couple=1.0)
    print(f"\nSensitivity, early growth with 1 GB stored and 1 GB egress per couple: ${model(5000, half)[1]:,.0f}")
