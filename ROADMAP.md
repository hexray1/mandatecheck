# mandatecheck — Roadmap

> Status: **Idea stage.** No users, no revenue, no production service. This roadmap starts with a demand test, not a build. Building before validating demand is the failure mode this plan is designed to avoid.

## Phase 0 — 14-day demand test (Days 1–14)

Goal: find out whether (a) agent builders / owners feel the authorization problem, and (b) websites/platforms that receive agent actions would integrate a 1-second permission check — and whether either side would pay.

### Week 1 (Days 1–7): Problem validation

- [ ] Publish the concept clearly (this repo + a short landing page or post) with one call to action: join the waitlist / book a 15-minute call.
- [ ] Identify 30–50 target people: AI agent builders, automation platform operators, and websites/services likely to receive agent-driven actions (commerce, booking, messaging, support).
- [ ] Reach out with a short, honest message: the problem, the 1-second check concept, and a request for a brief conversation. No fake traction claims.
- [ ] Run at least 10 problem interviews. Ask about real incidents: unauthorized agent actions, spending limits, disputes, why they block or distrust agents today.
- [ ] Record every response verbatim: who replied, what they said, whether the problem is urgent or merely "interesting."

### Week 2 (Days 8–14): Solution + willingness-to-pay validation

- [ ] Show interviewees a simple mock of the flow: owner sets mandate → agent presents token → website gets `authorized + limit` verdict in ~1 second.
- [ ] Ask the hard questions: Would you integrate this? What would block you? What would you pay per 1,000 checks / per month? Who signs off?
- [ ] Seek concrete commitment signals: waitlist sign-ups with a real work email, design-partner intent, introductions to a decision-maker, or a signed letter of intent. Compliments do not count.
- [ ] Publish a short honest summary of findings (numbers, quotes with permission, verdict) at the end of Day 14.

## Decision gates (end of Day 14)

Proceed to build **only if** most of these are true:

| Gate | Pass bar |
| --- | --- |
| Problem interviews completed | ≥ 10 real conversations |
| Interviewees confirming the problem is real and current | ≥ 6 of 10 |
| Concrete commitment signals (waitlist with work email, design-partner intent, LOI, decision-maker intro) | ≥ 5 |
| At least one side (websites/platforms or agent platforms) indicating willingness to pay | Yes, with a named price range |
| A reachable first pilot partner | ≥ 1 identified and willing |

If the gates are met: move to Phase 1.
If the gates are partially met: one focused 7-day extension targeting the weakest gate — once only, not repeatedly.
If the gates clearly fail: apply the kill criteria below.

## Kill criteria

Stop (or fundamentally pivot) if any of these hold after the test:

- Fewer than 5 of 30+ targeted outreaches reply at all, despite clear, relevant messaging — the problem is not urgent to the market.
- Interviewees consistently say existing login/session/API-key systems are "good enough" and no incident or cost makes them want a mandate check.
- Nobody will commit to anything concrete — no waitlist sign-ups, no design-partner intent, no introductions — only polite interest.
- Both sides expect the other side to pay, and neither will — no viable money model.
- A dominant platform is already shipping this as a free built-in standard, leaving no room for an independent layer.

Killing the idea on evidence is a success of the test, not a failure. The result will be documented honestly in this repo either way.

## Phase 1 — Minimal build (only if gates pass)

- Mandate issuance: owner creates a scoped, expiring, revocable mandate.
- Verification API: one call returns `authorized: true/false`, applicable limit, expiry, and audit reference — target ~1 second end to end.
- Revocation: instant, owner-controlled.
- Audit log: every check recorded for dispute resolution.
- Pilot with 1–3 design partners; measure check latency, false rejects, and whether the verdict actually changes website behaviour (allow vs. block vs. step-up confirmation).

## Phase 2 — Adoption (only if pilot works)

- SDKs and website plugins for common stacks.
- Free tier for individuals/small sites; per-verification and subscription pricing for platforms (hypothesis — see README).
- Open mandate format specification so other systems can interoperate.

## Principles throughout

- No fake users, revenue, or traction claims — ever. Numbers reported are numbers measured.
- No production build before the Day-14 gate decision.
- Security first: mandates are signed, short-lived, least-privilege, and revocable; owners never share passwords with websites.
- Every phase ends with a written, honest verdict: continue, pivot, or stop.
