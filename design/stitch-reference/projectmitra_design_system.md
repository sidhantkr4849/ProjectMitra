---
name: "ProjectMitra Infrastructure Intelligence"
description: "An authoritative, architectural enterprise SaaS design system for AI-powered government infrastructure monitoring and public transparency."
---

## Overview

ProjectMitra bridges internal government program controls and public civic transparency through a unified, high-trust infrastructure intelligence command center. The visual language is **Architectural Editorial** meets **Precision Command**: warm ivory canvases, midnight forest navigation authority, crisp 1px structural borders, generous breathing room, and restrained champagne gold accents.

Designed for four distinct personas—government program officers, civil contractors, field engineers, and citizens—the interface rejects cluttered legacy govtech portals in favor of calm, scannable hierarchy, tabular numeric precision, and consistent Lucide-inspired stroke iconography.

## Colors

The palette anchors on an authoritative **Midnight Forest** (`#142D29`) paired with **Deep Emerald** (`#244B40`) for interactive focus and primary actions. **Warm Ivory** (`#F5F3ED`) grounds the page canvas while **Pure White** (`#FFFFFF`) elevates primary content surfaces, with **Charcoal** (`#202824`) and **Muted Grey** (`#77817A`) delivering crisp typographic contrast. **Champagne Gold** (`#C6A56B`) is reserved sparingly for premium highlights, active indicators, and key executive callouts. Semantic status tokens (`#26845B` Success, `#D69A39` Warning, `#C64D4D` Danger) communicate project health strictly as functional signals.

- **Primary (Midnight Forest `#142D29`):** Establishes institutional authority, anchors the persistent navigation rail, and grounds key executive command bands.
- **Secondary (Deep Emerald `#244B40`):** Drives primary calls to action, interactive map clusters, and focus rings.
- **Premium Accent (Champagne Gold `#C6A56B`):** Used sparingly for selected navigation accents, high-priority badges, and signature telemetry highlights.
- **Status (Success, Warning, Danger):** Communicates on-track milestones (`success`), schedule or budget drift warnings (`warning`), and critical overrun alerts (`error`).

```yaml
colors:
  midnight-forest: "#142D29"
  deep-emerald: "#244B40"
  warm-ivory: "#F5F3ED"
  champagne-gold: "#C6A56B"
  on-champagne-gold: "#142D29"
  charcoal: "#202824"
  muted-grey: "#77817A"
  success: "#26845B"
  on-success: "#FFFFFF"
  success-container: "#D9F2E6"
  on-success-container: "#0E3B27"
  warning: "#D69A39"
  on-warning: "#202824"
  warning-container: "#FAECD4"
  on-warning-container: "#5C3D0A"
  light:
    primary: "#142D29"
    on-primary: "#FFFFFF"
    primary-container: "#244B40"
    on-primary-container: "#E2F1EC"
    secondary: "#244B40"
    on-secondary: "#FFFFFF"
    secondary-container: "#DCECE6"
    on-secondary-container: "#142D29"
    tertiary: "#755A28"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#F5E9D3"
    on-tertiary-container: "#412D00"
    error: "#C64D4D"
    on-error: "#FFFFFF"
    error-container: "#FADDDD"
    on-error-container: "#6E1818"
    background: "#F5F3ED"
    on-background: "#202824"
    surface: "#F5F3ED"
    surface-dim: "#E5E2D9"
    surface-bright: "#FFFFFF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#EFECE4"
    surface-container: "#E8E5DC"
    surface-container-high: "#DFDCD2"
    surface-container-highest: "#D6D3C8"
    on-surface: "#202824"
    surface-variant: "#E4E2DA"
    on-surface-variant: "#4B544E"
    outline: "#77817A"
    outline-variant: "#D4D1C7"
    inverse-surface: "#142D29"
    inverse-on-surface: "#F5F3ED"
    inverse-primary: "#C6A56B"
    shadow: "#142D29"
    scrim: "#142D29"
  dark:
    primary: "#A6CFC1"
    on-primary: "#0D241F"
    primary-container: "#244B40"
    on-primary-container: "#E2F1EC"
    secondary: "#8BB4A6"
    on-secondary: "#0D241F"
    secondary-container: "#1C3531"
    on-secondary-container: "#CCE8E2"
    tertiary: "#C6A56B"
    on-tertiary: "#271900"
    tertiary-container: "#5B4312"
    on-tertiary-container: "#FFEED7"
    error: "#FFB3AF"
    on-error: "#670310"
    error-container: "#871E23"
    on-error-container: "#FFDAD8"
    background: "#0E1A18"
    on-background: "#EAE8E1"
    surface: "#0E1A18"
    surface-dim: "#0E1A18"
    surface-bright: "#263834"
    surface-container-lowest: "#091210"
    surface-container-low: "#142D29"
    surface-container: "#19332E"
    surface-container-high: "#223E38"
    surface-container-highest: "#2C4A43"
    on-surface: "#EAE8E1"
    surface-variant: "#334B47"
    on-surface-variant: "#BFC9C1"
    outline: "#77817A"
    outline-variant: "#334B47"
    inverse-surface: "#EAE8E1"
    inverse-on-surface: "#142D29"
    inverse-primary: "#244B40"
    shadow: "#000000"
    scrim: "#000000"
```

## Typography

A disciplined three-family hierarchy pairs **Sora** for architectural, geometric headings with **DM Sans** for high-legibility body copy and **IBM Plex Mono** for project IDs, tender codes, GIS coordinates, and analytical figures. All numeric readouts, KPIs, and table columns use `tabular-nums` to ensure vertical alignment across dashboards.

```yaml
typography:
  display-lg:
    fontFamily: "Sora"
    fontSize: 48px
    fontWeight: 700
    lineHeight: 54px
    letterSpacing: -0.75px
  display-lg-mobile:
    fontFamily: "Sora"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 38px
    letterSpacing: -0.4px
  display-md:
    fontFamily: "Sora"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 42px
    letterSpacing: -0.5px
  display-md-mobile:
    fontFamily: "Sora"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Sora"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Sora"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.15px
  title-lg:
    fontFamily: "Sora"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "DM Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  title-sm:
    fontFamily: "DM Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  body-lg:
    fontFamily: "DM Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "DM Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "DM Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "DM Sans"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "DM Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.25px
  label-sm:
    fontFamily: "DM Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.4px
  mono-md:
    fontFamily: "IBM Plex Mono"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "IBM Plex Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
```

## Layout & Spacing

The platform uses a **12-column responsive grid** built on a strict **4px / 8px spatial rhythm**.
- **Public Landing Pages:** Max-width `1280px` container with `24px`–`32px` page margins and `64px`–`96px` vertical section rhythm.
- **Enterprise Dashboard:** Full-viewport `240px` persistent left navigation rail in Midnight Forest (`#142D29`) paired with a fluid Warm Ivory (`#F5F3ED`) workspace (`24px` gutters, `24px` page padding). Multi-column KPI bands (`4 columns` on desktop, `2 columns` on tablet, `1 column` on mobile) sit above asymmetric `7:5` or `8:4` analytical splits for GIS maps, AI risk feeds, and contractor tables.
- **Density Modes:** Comfortable density (`16px` cell padding, `24px` card padding) is standard for executive oversight; compact table density (`10px` vertical row padding) is used for high-volume tender and milestone logs.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 64px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy relies on **tonal surface stepping** and **crisp 1px hairline borders** (`outline-variant`) rather than heavy drop shadows.
- **Base Canvas:** `surface` (`#F5F3ED` Warm Ivory) grounds the workspace with a subtle architectural grid (`rgba(20, 45, 41, 0.035)`).
- **Cards & Data Panels:** `surface-container-lowest` (`#FFFFFF`) with a 1px `outline-variant` (`#D4D1C7`) border and a restrained ambient shadow (`0 1px 2px rgba(20, 45, 41, 0.04)`).
- **Chart & Map Styling:** Charts use clean horizontal gridlines in `outline-variant`, crisp 2px data strokes in `secondary` (`#244B40`) and `champagne-gold` (`#C6A56B`). Map canvases use deep forest green and neutral cartography (`#EAE7DF` land, `#DDD9CE` roads, `#142D29` / `#244B40` corridors) so status-coded project markers (`success`, `warning`, `error`, `champagne-gold`) stand out immediately.

## Shapes

Architectural precision calls for **refined, controlled corner radii**—avoiding excessive rounded cards. Cards and data containers use `10px` (`md`), interactive buttons and inputs use `8px` (`DEFAULT`), status chips and filter pills use `full` (`9999px`) or `6px` (`sm`) for tabular tags, and nested inner elements step down by `4px`.

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 10px
  lg: 14px
  xl: 20px
  full: 9999px
```

## Motion & Micro-interaction

Motion is **crisp, controlled, and purposeful**, reinforcing spatial orientation without theatrical bounce. Interactive hover and focus transitions complete in `120ms`. Dashboard cards, drawer inspections, and chart series animate with a smooth decelerating curve (`cubic-bezier(0.16, 1, 0.3, 1)`). Interactive map markers scale gently on hover and emit a restrained status ring only when flagging an active AI anomaly. All animations honor `prefers-reduced-motion`.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.16, 1, 0.3, 1)
  surface-exit:
    duration: 160ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
  chart-transition:
    duration: 380ms
    delay: 0ms
    timingFunction: cubic-bezier(0.16, 1, 0.3, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Authoritative, transparent, and plain-spoken. Avoid bureaucratic jargon ("pursuant to", "disbursement modality") and marketing fluff ("revolutionize", "seamlessly"). Write clearly for both a chief engineer and a curious citizen.
- **Capitalisation:** Sentence case for headings, navigation items, table headers, and button labels; uppercase only for compact monospace project IDs (`PM-2026-NH44`) and micro-labels.
- **Button & action labels:** Verb-led and specific (`Approve milestone`, `Inspect corridor`, `Export audit log`, `Flag delay`).
- **Numbers, dates, and units:** Use compact currency (`$48.2M`, `₹412 Cr`), exact percentages (`78.4%`), ISO or short dates (`22 Dec 2026`), and `tabular-nums` everywhere.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
