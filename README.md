# mandatecheck

**AI agent permission verification — check owner authorization and limits in 1 second.**

> Status: **Idea stage.** No users, no revenue, no production service yet. This repository documents the concept and a 14-day demand test (see [ROADMAP.md](ROADMAP.md)). Nothing here is a live product claim.

## What it is

mandatecheck is a planned verification layer for AI agents that act on behalf of a person or business. Before an agent performs a consequential action — sending a message, making a payment, placing an order, publishing content, changing account settings — the receiving website or service can ask one fast question:

> **Did the owner actually authorize this agent to do this, and is it within the owner's limit?**

mandatecheck aims to answer that question in about one second with a simple yes/no plus the applicable limit, instead of every website having to guess whether an automated action was truly approved by its owner.

## The problem

AI agents are starting to browse, buy, book, message, and operate accounts for their owners. That creates a trust gap on the other side:

- A website receiving an agent's request cannot easily tell whether the human owner authorized that specific action, or whether the agent went beyond its instructions.
- Owners have no standard way to express scoped permission: *"You may spend up to ₹5,000"*, *"You may message support, but never publish publicly"*, *"You may book travel under this budget, nothing else."*
- When something goes wrong, there is no shared record of what was authorized, when, and up to what limit — so disputes are hard to resolve.
- Existing login/session systems prove *who* is signed in; they do not prove *what this agent was allowed to do* in this moment.

Without a permission check, websites must either block agents entirely or trust them blindly. Both outcomes are bad.

## How it works (concept)

1. **Owner sets a mandate.** The owner defines scoped permissions for their agent: allowed action types, spending or rate limits, expiry time, and revocation controls.
2. **Agent presents a mandate reference.** When the agent attempts an action on a website, it presents a short-lived, signed mandate token (not the owner's password or full credentials).
3. **Website verifies in ~1 second.** The website calls mandatecheck (or verifies the signature locally) with the action type and amount. The response is a clear verdict:
   - `authorized: true/false`
   - the applicable limit (for example, max amount or allowed action scope)
   - mandate expiry and a reference ID for audit
4. **Owner can revoke anytime.** Revoking a mandate immediately invalidates future checks, without changing account passwords.
5. **Audit trail.** Every check is logged so owner, agent operator, and website can later see what was authorized and when.

Design principles for any future implementation:

- **Least privilege:** a mandate grants only the scope the owner chose — nothing more.
- **Short-lived and revocable:** mandates expire and can be killed instantly.
- **No secret sharing:** websites verify a signed claim; they never receive the owner's credentials.
- **Fast and simple:** one API call, one clear verdict, minimal integration work for websites.

## Money model (hypothesis, untested)

These are hypotheses to validate during the demand test, not existing revenue:

- **Per-verification pricing** for websites/platforms that check agent mandates at scale (for example, a small fee per 1,000 checks after a free tier).
- **Subscription tiers** for agent platforms and businesses that issue and manage mandates for their users, with higher limits, audit retention, and admin controls.
- **Free tier** for individual owners and small sites, to seed adoption — a permission network only works if both sides use it.

No pricing is final. The first question is whether anyone wants this badly enough to integrate and pay.

## Roadmap

See [ROADMAP.md](ROADMAP.md) for the full plan. In short:

1. **Days 1–14:** Demand test only — talk to agent builders and websites that receive agent traffic, publish the concept, measure real interest (sign-ups, replies, integration intent). No production build yet.
2. **Gate:** Proceed only if the demand signals in ROADMAP.md are met; otherwise stop or pivot honestly.
3. **If validated:** Build a minimal verification API (mandate issuance, 1-second check, revocation, audit log), then a small pilot with a few design partners.
4. **Later:** SDKs, website plugins, and standardisation of mandate formats.

## Honest status

- Idea stage only. **No users, no revenue, no live service.**
- This repository currently contains documentation only — no production code.
- The next step is a 14-day demand test with explicit pass/fail gates and kill criteria (see ROADMAP.md).
- If the test fails, the honest outcome is to stop or pivot, and say so here.

## License

To be decided if and when the project moves beyond the idea stage.
