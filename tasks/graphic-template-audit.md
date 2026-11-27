# Graphic template design audit — 27 November 2026

## Scope and design decisions

Redesigned all 35 existing styles, preserving their IDs, categories, School DNA inputs, editable layers, and five output formats. The supplied school-poster references guided stronger headline hierarchy, photography, architectural framing, editorial spacing, and varied compositions. Existing app photographs are retained; the supplied reference logos and school identities are not copied.

The former picker used simplified placeholder previews. It now uses the actual composition and school content through the same element renderer as the editor. Fonts are bundled locally with their open-font licenses. PNG rendering waits for fonts and preserves tracking, rotated decorations, frame crops, and transparent outline shapes.

## Individual style review

Each row was reviewed in portrait, square, story and landscape contact sheets. Structural tests additionally cover all 175 style/format combinations, including A4. Review copy is representative; final school-specific copy and uploaded photo crops still deserve a check before publishing.

| Template | Final art direction |
| --- | --- |
| Bold Type Admissions | Bold oversized type, a portrait arch and a contrasting admission ribbon. |
| Community Circle | Full-bleed community photograph with a quiet central editorial window. |
| Aurora Spotlight | Oversized luminous circles and bold typography on a deep brand field. |
| Split Arch Admissions | Architectural colour split with a tall arched student portrait. |
| Open House Invitation | Centered invitation typography above an asymmetric campus photograph. |
| Campus Prospectus | Wide campus photograph with an overlapping editorial title panel. |
| Editorial Prospectus | Warm paper, a typographic brand spine and generous editorial spacing. |
| Heritage Crest | Fine double rules, a centered crest and classic academic typography. |
| Modern Campus Folio | Asymmetric campus photograph with a bold numbered folio panel. |
| Academic Pillars Card | Three staggered architectural columns and large numbered highlights. |
| Why Choose Us Steps | Four ascending brand-colour steps beside an arched student portrait. |
| Bauhaus Geometric | Geometric circle and arch balanced with a numbered editorial list. |
| Parent Promise Checklist | Full-height learner photograph beside a clean numbered promise column. |
| Academic Excellence Card | An oversized quotation mark and expressive serif school manifesto. |
| Discovery Lab Showcase | Asymmetric laboratory photo mosaic with a contrasting caption tile. |
| Celebration Backdrop | Immersive celebration photograph with a cinematic lower headline. |
| Kinetic Poster | Oversized athletic type and a slanted stripe on a vivid brand field. |
| Storybook Discovery | Warm serif storytelling with a soft arch and a quiet circular sun. |
| Gala & Showcase Night | A fine architectural arch frames centered evening invitation typography. |
| Cultural & Arts Showcase | A circular event photograph balances large expressive display type. |
| Annual Fun Day Fiesta | A generous celebration arch beside an open numbered activity list. |
| Sports & Field Day | Athletic track stripes, oversized type and a full-height action photo. |
| STEAM & Maker Fair | Wide laboratory photograph and an overlapping maker-fair caption. |
| Creative Holiday Camp | Playful geometric accents with oversized type and an open editorial list. |
| Clubs & Carnival Day | A bold carnival arch encloses a centered, high-energy invitation. |
| We're Hiring Educators | A dark recruitment column beside full-height classroom photography. |
| Faculty Open Call | Swiss recruitment typography with a bold plus and clear ruled details. |
| Academic Leadership Brief | A fine vertical accent and elegant serif type for academic leadership. |
| Grow With Our Campus | A tall architectural campus photograph beside quiet career typography. |
| Quick-Apply Role Card | Direct oversized recruitment typography with a contrasting action strip. |
| Official School Notice | Centered school letterhead and calm serif typography for formal notices. |
| Term Dates & Calendar | A dark calendar spine beside a spacious ruled information column. |
| Important Parent Update | A prominent alert mark and high-contrast action band for parent updates. |
| School Milestone & Pride | An arched celebration photograph with a small milestone medallion. |
| Monthly Campus Digest | Newspaper-style masthead above asymmetric campus photography and notes. |

## Corrections from final review

- Replaced repeated archetypes with distinct geometry and hierarchy for every style.
- Fitted text to its allocated frame, including long school names.
- Kept split-layout school names inside protected colour/paper panels.
- Moved admissions and sports headlines clear of bright photos.
- Matched circle and arch crops between editor previews and exported artwork.
- Preserved whole default student portraits in landscape instead of cutting off heads.
- Moved the kinetic accent away from headline and supporting copy.
- Fixed small index/quote/alert overlaps and calendar-header contrast.
- Fixed mobile overflow and active-category contrast; checked a 390px viewport (375px content width, no horizontal overflow).

## Verification and boundaries

- Focused Graphic Designer suite: 100 tests passed across 13 files; full repository suite: 247 tests passed across 49 files.
- TypeScript check, full ESLint, production build, and whitespace check passed.
- Production dependency audit: no known vulnerabilities found.
- Local app renders the authenticated designer and School DNA previews.
- Gallery renders through the real PNG export function; this validates drawing without saving to Supabase.
- Stored exports remain unverified: the app reports missing server-side Supabase administration configuration. No credentials or provider settings were changed and no paid generation ran.
- Existing saved compositions are preserved. Select a redesigned style to apply it to an existing project.
- No deployment performed.

Review images are in `artifacts/template-review/`.
