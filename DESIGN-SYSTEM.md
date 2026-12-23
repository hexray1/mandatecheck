# MandateCheck Design System v2 — "Warm Professional"

Single source of truth: **`styles.css`** (no external fonts, no CDN, no build step).
Clay.com-inspired warmth — cream canvas, ink text, violet accent, pill geometry,
soft warm shadows — tightened for a trust/security product: stronger contrast,
calmer gradients, editorial type scale, consistent focus states.

**Compatibility contract:** every class used by the existing 26 pages + `app.js`
keeps working unchanged. Classes that used to live in page-local `<style>` blocks
(docs/api/developers, guides, integrations, use-cases, security, info pages,
landing `lp-*`, dashboard `mc-*`, auth/settings) are absorbed into `styles.css`
(sections 12 + 19, plus lane-scoped blocks). **Pages may delete their local
`<style>` blocks**; keeping them is harmless (identical values, later cascade wins).
New markup should use the vocabulary below — do not add new page-local styles.

---

## 1. Tokens (CSS custom properties on `:root`)

### Color
| Token | Value | Use |
|---|---|---|
| `--bg` | `#faf6ef` | warm cream page canvas |
| `--bg-soft` | `#f4eee1` | recessed surface, hover fills |
| `--cream` | `#fffdf8` | raised warm surface, input bg |
| `--card` | `#ffffff` | card surface |
| `--ink` / `--ink-2` | `#17130e` / `#2c2619` | primary text (17.2:1 on `--bg`) |
| `--muted` | `#57503f` | secondary text (7.4:1 on `--bg`) |
| `--dim` | `#6f6656` | labels/tertiary text (5.3:1 on `--bg`, AA) |
| `--line` / `--line-soft` | `#e7ddcb` / `#f0e8d8` | hairline borders |
| `--violet` | `#6d28d9` | accent, links, focus (7.1:1 on white) |
| `--violet-strong` | `#5b21b6` | violet text on lilac (7.6:1) |
| `--violet-2` (= legacy `--violet2`) | `#a78bfa` | **decorative only** — never small text |
| `--lilac` / `--lilac-soft` | `#ede9fe` / `#f5f1ff` | violet tint surfaces |
| `--green` / `--green-bg` / `--green-line` | `#047857` / `#ecfdf5` / `#6ee7b7` | success / ALLOWED |
| `--red` / `--red-bg` / `--red-line` | `#b91c1c` / `#fef2f2` / `#fca5a5` | danger / BLOCKED |
| `--amber` / `--amber-bg` / `--amber-line` | `#92400e` / `#fffbeb` / `#fcd34d` | warning / demo / planned |
| `--blue` / `--blue-bg` / `--blue-line` | `#1d4ed8` / `#eff6ff` / `#93c5fd` | info |

All text colors meet WCAG AA (≥4.5:1) on their intended backgrounds.

### Typography (system stack only)
`--font-sans` system-ui stack · `--font-mono` ui-monospace stack.
Scale: `--text-xs .75` · `--text-sm .875` · `--text-base 1` · `--text-md 1.0625` ·
`--text-lg 1.25` · `--text-xl 1.5` · `--text-2xl 1.875` · `--text-3xl 2.375` (rem) ·
`--display clamp(2.75rem,6.5vw,4.75rem)` for hero H1.
Leading: `--leading-tight 1.08` / `--leading-snug 1.3` / `--leading-body 1.65`.
Tracking: `--tracking-tight -.03em` (display), `--tracking-snug -.015em` (headings),
`--tracking-label .12em` (uppercase eyebrows). Weights: 550–650 body emphasis,
700–800 headings/labels, 850–900 display/prices.

### Spacing, radius, shadow, motion, layout
- Spacing (4px base): `--sp-1…--sp-24` = 4/8/12/16/20/24/32/40/48/64/80/96px.
- Radius: `--radius-sm 10` · `--radius-md 16` · `--radius 24` (cards) ·
  `--radius-lg 32` (panels) · `--radius-pill 999` (buttons/badges/nav).
- Shadows (warm-tinted): `--shadow-sm/md`, `--shadow` (panels), `--shadow-lg`,
  `--shadow-violet` (violet CTA), `--ring` (focus ring for inputs).
- Motion: `--ease cubic-bezier(.2,.7,.2,1)`, `--dur-fast .15s`, `--dur .25s`, `--dur-slow .6s`.
- Layout: `--wrap 1160px`, `--wrap-narrow 820px`, `--nav-h 64px`.
- Z-index: `--z-nav 60`, `--z-menu 65`, `--z-sticky-cta 70`, `--z-modal 90`, `--z-toast 99`.

---

## 2. Class vocabulary (use exactly these)

### Layout & utilities
`.wrap` (=`.container`) centered 1160px · `.wrap-narrow` 820px · `.glow` ambient
backdrop div · `main` auto top-padding for fixed nav · `section`/`.section` 80px
rhythm, `.section-sm` 48px · `.flex` row wrap · `.mt/.mb/.mt-sm/.mb-sm` ·
`.center` · `.divider` · `.lead` · `.mono` · `.visually-hidden` · `.skip-link`
(aliases `.skip`, `.lp-skip`) · `kbd`.

### Header / nav / breadcrumbs
`nav.top > .nav-in > a.logo (span.logo-mark + Mandate<span>Check</span>) +
.nav-links#navLinks (a.on / a[aria-current]) + .nav-cta + button.menu-btn#menuBtn`
Floating glass pill; ≤860px `.nav-links` becomes dropdown panel, toggled with
`.open` (app.js `toggleMobileMenu()`), `aria-expanded` on the button.
Breadcrumbs: `ol.breadcrumbs > li > a … li[aria-current="page"]`
(legacy centered variant: `.breadcrumb`).

### Buttons
`.btn` base (white pill) + one variant: `.btn-primary` (ink), `.btn-violet`,
`.btn-ghost`, `.btn-danger` (+`.btn-danger-solid` in settings).
Sizes `.btn-sm`, `.btn-lg`, `.btn-block`. Hover lift, `:focus-visible` violet
outline, disabled via `[disabled]`. Inner label span: `.btn-label`.

### Hero & section heads
`.hero` / `.page-hero` (centered; `h1` with gradient `em`, `p`, `.hero-cta`,
`.hero-note`) · `.pill` announcement chip with `.dot` status dot ·
`.sec-tag` (=`.eyebrow`) · `.sec-title` · `.sec-sub` · `.sec-head` (h2+p block) ·
`.strip` capability chips · `.final-cta` gradient closing panel.

### Cards & grids
`.grid2/.grid3/.grid4`, `.bento` (+`.wide`, `.tint-v/.tint-a/.tint-g/.tint-k`,
`.big-n`), `.card` (+`.card-hover` lift, `.icon` tile, `.step-num`),
`.guide-card`, `.link-grid`, `.info-grid` (`.k` label / `.v` value),
`.concept-grid/.concept`, `.scenario-wide`, `.limit-card`, `.danger-card`.
Product mock: `.mock > .mock-card > .mock-bar (.url) + .mock-body >
.mock-row / .mock-verdict.ok|.no (.big)`, floating chips `.mock-float.f1/.f2`.

### Badges, alerts, callouts
`.badge` + `.badge-live` (green) `.badge-revoked` (red) `.badge-expired` (grey)
`.badge-demo`/`.badge-planned` (amber) `.badge-guide`/`.badge-violet` (lilac)
`.badge-blue`. Status dots: `.dot-live/.dot-plan/.dot-check`.
`.alert` + `.alert-success/.alert-danger/.alert-warning/.alert-info`;
legacy equivalents `.callout` (+`.callout-violet/.callout-demo/.callout-live/
.callout-amber/.warn`), `.demo-note`, `.honest`, `.key-points`, `.escalate`.

### Forms
`.field > label + input/select/textarea + .err` (`.err.show` to reveal;
`aria-invalid="true"` gets red ring) · `.field-hint` · `.char-count` ·
`.form-row` 2-col · `.check-field/.check-label` checkbox rows ·
`.switch-row` + `button.switch` (`.on` / `aria-checked`) ·
`.billing-toggle` segmented control (button `.on`) ·
range slider styled globally (pricing calculator).
Auth: `.auth-wrap > .card.auth-box` (`.auth-sub`, `.auth-alt`, `.auth-back`,
`.auth-forgot`, `.auth-error`, `.auth-badge`, `.auth-session`, `.auth-submit`, `.or`).

### Tool / verdict / code
`.tool > .tool-head` panel · `.code-box.show > .lbl + .code-val` token display ·
`.verdict.show.ok|.no > .big + p` · `.empty > .big-ic` empty state ·
`pre`/`code` dark blocks, inline `p code` lilac chip ·
`.code-card > .code-head (.lang/.file) + pre`, `.codeblock > .codeblock-head`,
`.copy-btn` (`.copied` state) · `.code` / `.code-teaser` / `.lp-code` with syntax
spans `.k/.kw` violet, `.s/.str` string, `.c/.cm` comment, `.num`, `.ok`, `.no` ·
`.endpoint > .method.method-get|.method-post|.method-delete|.method-put + .path`
(alt: `.endpoint-line`) · `.status-line` · `.req` / `.opt` markers.

### Tables & data
`.tbl-wrap > table` (sticky-style cream header, row hover) · `.tbl` plain table ·
`.cmp-wrap > table.cmp-table` compare (`.cmp-us` highlighted column,
`.win/.lose/.bad` cells) · `.feat-table` pricing feature table (`.yes/.no`) ·
`.calc-tiers tr.on`, `.status-tbl`, `.summary-tbl` ·
`.status-row (.name/.desc)` · `.stats > .stat (.n/.l)` · `.progress > i` ·
`.pagination` (a/span, `[aria-current="page"]`) · `.tabs > .tab` (`.on`/`aria-selected`).

### Pricing & calculator
`.price-card` (+`.featured` ink inverted, `.price > small`, `ul.feat`) ·
`.calc > .calc-head + .calc-grid (.calc-controls: .calc-input-row, range,
.calc-scale, .calc-presets button.on, .calc-note) + .calc-result
(.calc-plan-row, .calc-plan, .calc-price, .calc-sub, .calc-bar > i, .calc-rows)`.

### Content
`.prose` article typography · `.toc` (pill links, or boxed with `h2+ol`) ·
`.guide-meta` chips · `.card-meta` · `.checklist` / `.check` ✓ lists ·
`.steps` numbered · `.flow` pill chain (`.gate` highlighted) · `.flow-step` ·
`.qs-list/.qs-step` quickstart · `.dev-h2/.dev-sub` · `.int-head` ·
`.mandate` scope chips · `.attempts > .attempt.ok|.no (.amt, .verdict-word)` ·
`.read-more` prev/next cards · `.tl > .tl-item (.plan) > .tl-date` timeline ·
`.faq-item > button.faq-q (.chev) + .faq-a` (`.open`), or `details.lp-faq > summary`,
`.faq-cat` category label · `.big404`.

### Footer (mega)
`footer > .wrap > .foot-grid.sitemap` (brand + 5 link columns; `.lp-sitemap`
variant on landing) `> .foot-brand (logo + p) + .foot-col (h4 + a…)` then
`.foot-bottom`. Legacy simple footer: `.foot-in` / `.foot-links`.

### Dashboard app shell
`.shell > aside.sidebar + .app-main` · `.side-link` (`.on`/`aria-current`) ·
`.side-user` · `.topbar` · dashboard-only `body.mc-dash` scope with
`.mc-side-nav`, `.mc-health` + `.mc-health-dot.is-loading|.is-ok|.is-error`,
`.mc-section/.mc-section-head`, `.mc-form-note`, `.mc-token-meta`, `.mc-how`,
`.mc-steps`, `.mc-callout`, `.mc-checklist`, `.mc-subtle`, `.mc-verdict-empty`,
`.mc-verdict-pill.is-allowed|.is-blocked`, `.mc-audit-card`, `.mc-endpoints`,
`.mc-state/.mc-state-error`, `.mc-skel` skeleton, `.mc-badge-created`, `.mc-skip`.
Settings: `.settings-card`, `.settings-avatar`, `.strength` meter.
Landing-only `lp-*`: `.lp-hero .lp-sec .lp-mock .lp-mandate-head .lp-chip
.lp-limitbar(.over) .lp-slider-row .lp-amt .lp-verdict .lp-audit .lp-mock-note
.lp-status .lp-steps .lp-step-visual .lp-api .lp-code/.lp-code-bar/.lp-copy
.lp-uc .lp-cap .lp-cur .lp-quote .lp-card-link .lp-price-note .lp-faq
.lp-foot-status`.

### Feedback & overlays
`.toast` (`.show`; created by app.js `toast()`) ·
`.sticky-cta` mobile bottom bar (only `body.landing`, ≤860px) ·
`.modal-backdrop.open > .modal` · `.avatar`.

---

## 3. Rules for lanes

1. **Tokens only** — no hard-coded hex in new CSS except inside `styles.css`
   component definitions; reference `var(--…)`. `--violet2` is a legacy alias
   of `--violet-2`; prefer `--violet-2` in new code.
2. **No new page-local `<style>` blocks.** Need a new component? Add it to
   `styles.css` in the matching numbered section and document it here.
3. **Accessibility:** keep `:focus-visible` outlines; interactive elements get
   real `<button>`/`<a>`; state via `.on`/`.open`/`.show` **plus** ARIA
   (`aria-expanded`, `aria-current`, `aria-selected`, `aria-checked`,
   `aria-invalid`); text ≥4.5:1 (never `--violet-2`/`--dim` on tinted bg for
   small text); touch targets ≥40px.
4. **Motion:** entrance via `.reveal` (+`.d1/.d2/.d3` stagger). All animation
   and transitions are disabled under `prefers-reduced-motion: reduce` —
   do not re-enable per-page.
5. **Responsive breakpoints:** 1080 / 980 / 920 / 860 (nav→menu, grids→1col,
   shell→topbar, sticky CTA) / 720 / 640 / 560 / 520 / 380. Test 360px width:
   no horizontal scroll (tables scroll inside `.tbl-wrap`/`.cmp-wrap`).
6. **Print & forced-colors** are handled globally; don't fight them.
7. Demo/planned honesty styling: amber `.badge-demo`/`.badge-planned` +
   `.demo-note`/`.honest` — never style demo state as live green.
