export const navSections = [
  { id: "overview", label: "Overview" },
  { id: "signature", label: "Signature" },
  { id: "color-primitives", label: "Color primitives" },
  { id: "semantic-colors", label: "Semantic colors" },
  { id: "typography", label: "Typography" },
  { id: "layout", label: "Layout" },
  { id: "shape", label: "Shape" },
  { id: "elevation", label: "Elevation" },
  { id: "motion", label: "Motion" },
  { id: "iconography", label: "Icons" },
  { id: "accessibility", label: "Accessibility" },
  { id: "inventory", label: "Inventory" },
  { id: "components", label: "Components" },
  { id: "patterns", label: "Patterns" },
  { id: "contribution", label: "Contribution" },
] as const;

export const semanticColorGroups: {
  title: string;
  description: string;
  pairs: { label: string; bg: string; fg: string; usage: string }[];
}[] = [
  {
    title: "Surface & content",
    description: "The neutral canvas and content hierarchy. These tokens should dominate most screens.",
    pairs: [
      {
        label: "Background",
        bg: "background",
        fg: "foreground",
        usage: "Application canvas and default text.",
      },
      { label: "Card", bg: "card", fg: "card-foreground", usage: "Raised or grouped content surfaces." },
      {
        label: "Popover",
        bg: "popover",
        fg: "popover-foreground",
        usage: "Transient floating content such as menus and dialogs.",
      },
      { label: "Muted", bg: "muted", fg: "muted-foreground", usage: "Low-emphasis content and quiet controls." },
    ],
  },
  {
    title: "Actions & emphasis",
    description:
      "Interactive hierarchy. Choose the role from the action's importance, never from personal color preference.",
    pairs: [
      {
        label: "Primary",
        bg: "primary",
        fg: "primary-foreground",
        usage: "The single most important action or selected state in a context.",
      },
      {
        label: "Secondary",
        bg: "secondary",
        fg: "secondary-foreground",
        usage: "Supporting actions and neutral controls.",
      },
      {
        label: "Accent",
        bg: "accent",
        fg: "accent-foreground",
        usage: "Cyan product accent for complementary emphasis, never a substitute for status.",
      },
    ],
  },
  {
    title: "Feedback",
    description:
      "Meaning-bearing status roles. Pair color with text or iconography so status is never communicated by hue alone.",
    pairs: [
      {
        label: "Success",
        bg: "success",
        fg: "success-foreground",
        usage: "Completed, available, synced, or confirmed outcomes.",
      },
      {
        label: "Warning",
        bg: "warning",
        fg: "warning-foreground",
        usage: "Attention required without immediate data loss or failure.",
      },
      {
        label: "Destructive",
        bg: "destructive",
        fg: "destructive-foreground",
        usage: "Errors, irreversible actions, failed operations, and removal.",
      },
    ],
  },
];

export const semanticColorUsage = [
  {
    token: "primary",
    use: "Primary CTA, selected toggle, focus ring, active navigation.",
    avoid: "Decorating every card or showing success/error state.",
  },
  {
    token: "accent",
    use: "Complementary product emphasis, series identity, decorative data accents.",
    avoid: "Warning or informational status without a label.",
  },
  {
    token: "muted",
    use: "Secondary copy, inactive surfaces, tracks, helper text.",
    avoid: "Critical instructions or the only indication of state.",
  },
  {
    token: "success / warning / destructive",
    use: "Explicit feedback with a matching icon or message.",
    avoid: "Brand decoration or media categorisation.",
  },
  {
    token: "*-foreground",
    use: "Text and icons placed directly on the matching solid token.",
    avoid: "Using an on-color token on unrelated surfaces.",
  },
] as const;

export const lineTokens = [
  { label: "Border", varName: "border", usage: "Structural separation and container outlines." },
  { label: "Input", varName: "input", usage: "Form-control boundary where it differs from general borders." },
  { label: "Ring", varName: "ring", usage: "Keyboard focus and active control emphasis." },
] as const;

export const typeFamilies = [
  {
    name: "Syne",
    role: "Display",
    sampleClassName: "font-display font-bold",
    usage: "Headings, hero titles and expressive statistic values.",
  },
  {
    name: "DM Sans",
    role: "Interface",
    sampleClassName: "font-sans",
    usage: "Body copy, controls, labels, tables and navigation.",
  },
  {
    name: "Playfair Display",
    role: "Editorial",
    sampleClassName: "font-serif italic",
    usage: "Long-form film and series synopsis text only.",
  },
] as const;

export const typeRoles = [
  { name: "display-hero", className: "text-display-hero", meta: "56px · 800 · 1.05 · -0.02em", display: true },
  { name: "display-md", className: "text-display-md", meta: "48px · 700 · 1.10 · -0.015em", display: true },
  { name: "display-title", className: "text-display-title", meta: "36px · 700 · 1.15 · -0.01em", display: true },
  { name: "heading-lg", className: "text-heading-lg font-semibold", meta: "24px · 600 · 1.25" },
  { name: "heading-md", className: "text-heading-md font-semibold", meta: "20px · 600 · 1.30" },
  { name: "heading-sm", className: "text-heading-sm font-semibold", meta: "18px · 600 · 1.35" },
  { name: "heading-xs", className: "text-heading-xs font-semibold", meta: "16px · 600 · 1.40" },
  { name: "body-lg", className: "text-body-lg", meta: "17px · 400 · 1.60" },
  { name: "body", className: "text-body", meta: "15px · 400 · 1.60" },
  { name: "body-sm", className: "text-body-sm", meta: "14px · 400 · 1.43" },
  { name: "caption", className: "text-caption text-muted-foreground", meta: "12px · 400 · 1.40" },
  { name: "overline", className: "text-overline uppercase text-muted-foreground", meta: "10px · 600 · 0.30em" },
] as const;

export const spacingSteps = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24] as const;

// Tailwind's default screens (no override in tailwind.config.ts) — listed
// here for the same reason spacing is: not a reinvented scale, but real
// breakpoints used throughout the app deserve a reference table like every
// other dimension in this catalog, not just a passing mention in prose.
export const breakpoints = [
  { name: "sm", value: "640px", usage: "First reflow point — grids go from a single column to 2–3." },
  { name: "md", value: "768px", usage: "Moderate reflow and type-scale bumps (e.g. SectionHeader's title size)." },
  {
    name: "lg",
    value: "1024px",
    usage:
      "The desktop/mobile split — AppShell swaps the sidebar for the mobile header here. Reachable in the packaged app itself (tauri.conf.json's window minWidth is 360, well below this breakpoint), not just via `pnpm dev` in a resized browser — resizing the real desktop window crosses it too.",
  },
  { name: "xl", value: "1280px", usage: "Further grid reflow on wide layouts (e.g. the genre grid on Home)." },
  { name: "2xl", value: "1536px", usage: "Rare — used sparingly for grids that still have room to add a column." },
] as const;

export const radii = [
  { name: "sm", className: "rounded-sm", usage: "Tight internal details — calendar cells, decorative tiles." },
  {
    name: "xl",
    className: "rounded-xl",
    usage: "Compact rows and tiles (Tile itself). Same physical size as sm, different role.",
  },
  { name: "md", className: "rounded-md", usage: "Compact controls." },
  {
    name: "2xl",
    className: "rounded-2xl",
    usage: "Default control radius — Input, Select, Toast, nav rows. Same physical size as lg.",
  },
  { name: "card", className: "rounded-card", usage: "Media cards and compact content blocks." },
  { name: "panel", className: "rounded-panel", usage: "Cards, panels and grouped sections." },
  { name: "shell", className: "rounded-shell", usage: "Navigation shells and page-level containers." },
  { name: "hero", className: "rounded-hero", usage: "Hero regions and the largest visual surfaces." },
] as const;

export const shadows = [
  { name: "elevation-xs", className: "shadow-elevation-xs", usage: "Subtle separation from the canvas." },
  { name: "elevation-sm", className: "shadow-elevation-sm", usage: "Default card elevation." },
  { name: "elevation-md", className: "shadow-elevation-md", usage: "Floating or interactive surfaces." },
  { name: "elevation-lg", className: "shadow-elevation-lg", usage: "Overlays and prominent floating content." },
  { name: "elevation-xl", className: "shadow-elevation-xl", usage: "Rare, highest physical separation." },
  { name: "glow", className: "shadow-glow", usage: "Primary action emphasis, not structural depth." },
] as const;

export const surfaceHierarchy = [
  { name: "Tile", recipe: "border + rounded-xl", usage: "Dense rows and nested blocks." },
  { name: "Panel", recipe: "border + flat semantic fill", usage: "Grouped content without glass or elevation." },
  { name: "Card", recipe: ".surface + blur + elevation-sm", usage: "Independent content modules." },
  { name: "Hero", recipe: "large radius + contextual treatment", usage: "Page introduction and immersive media." },
] as const;

export const tintScale = [
  { value: "[0.02]", usage: "Nested content directly below a tinted header." },
  { value: "[0.03]", usage: "Subtle panels and quiet list rows." },
  { value: "[0.04]", usage: "Icon containers and light hover states." },
  { value: "5", usage: "Skeletons, navigation surfaces and inactive controls." },
  { value: "[0.06]", usage: "Hover or selected state over an already tinted surface." },
  { value: "[0.08]", usage: "Progress tracks." },
  { value: "10", usage: "Separators, standard tracks and close-button hover." },
  { value: "20", usage: "Strong idle boundaries and unwatched markers." },
] as const;

export const motionTokens = [
  { name: "fast", value: "200ms", className: "duration-fast", usage: "Micro-interactions and disclosure icons." },
  { name: "base", value: "300ms", className: "duration-base", usage: "Default hover and state transitions." },
  { name: "medium", value: "500ms", className: "duration-medium", usage: "Section-level transitions." },
  { name: "slow", value: "600ms", className: "duration-slow", usage: "Entrance motion." },
  { name: "slower", value: "700ms", className: "duration-slower", usage: "Progress and deliberate reveals." },
  { name: "slowest", value: "1000ms", className: "duration-slowest", usage: "Hero choreography only." },
] as const;

export const zIndexScale = [
  { name: "raised", value: "10", usage: "Raised element inside a local stacking context." },
  { name: "sticky", value: "30", usage: "Sticky headers and catalog navigation." },
  { name: "dropdown", value: "40", usage: "Menus and popovers." },
  { name: "overlay", value: "50", usage: "Dimmed overlay backdrops." },
  { name: "modal", value: "50", usage: "Dialog and sheet content." },
  { name: "toast", value: "60", usage: "Notifications above overlays." },
  { name: "command-palette", value: "100", usage: "Global command interface." },
] as const;

export const buttonVariants = [
  { name: "default", use: "Primary action; normally one per region." },
  { name: "secondary", use: "Supporting action with visible weight." },
  { name: "outline", use: "Neutral action on complex or card surfaces." },
  { name: "ghost", use: "Low-emphasis toolbar and inline action." },
  { name: "destructive", use: "Irreversible or high-risk action." },
] as const;

export const buttonSizes = [
  { name: "sm", meta: "36px high", use: "Dense desktop forms and local controls." },
  { name: "default", meta: "44px high", use: "Standard action and preferred touch target." },
  { name: "lg", meta: "48px high", use: "Hero and onboarding actions." },
  { name: "icon", meta: "40 × 40px", use: "Icon-only action with an accessible name." },
] as const;

export const badgeVariants = [
  "default",
  "secondary",
  "outline",
  "success",
  "warning",
  "destructive",
  "movie",
  "series",
] as const;

export const iconSizes = [
  { size: 16, className: "size-4", usage: "Inline labels, table actions and dense controls." },
  { size: 20, className: "size-5", usage: "Default buttons, navigation and status messages." },
  { size: 24, className: "size-6", usage: "Standalone actions and prominent content." },
  { size: 28, className: "size-7", usage: "Empty states and rare illustrative moments." },
] as const;

export const accessibilityChecklist = [
  "Use semantic HTML before adding ARIA.",
  "Every interactive element must have a visible focus state and keyboard path.",
  "Pair status color with a label, icon or message; never encode meaning with hue alone.",
  "Maintain 4.5:1 for normal text, 3:1 for large text and essential non-text UI.",
  "Prefer the 44px default action height; reserve compact controls for dense desktop contexts.",
  "Honor both the app reduce-motion preference and the operating-system media query.",
  "Icon-only actions require an aria-label or visually hidden text.",
  "Error messages should explain what happened and the next available action.",
] as const;

export const contributionChecklist = [
  "Start from an existing semantic token or component recipe; avoid raw color values in feature code.",
  "Add a variant only when it represents a repeatable product meaning, not a one-off visual treatment.",
  "Document anatomy, usage, states, content guidance and accessibility in this catalog.",
  "Test keyboard interaction and both light/dark themes, including every user-selectable accent.",
  "Add or update unit tests when a component API or token contract changes.",
  "Run format, lint, typecheck and tests before committing.",
] as const;

export const componentStateModel = [
  {
    state: "Enabled",
    appliesTo: "All interactive components",
    expectation:
      "The control communicates its purpose and is available to pointer, keyboard and assistive technology users.",
  },
  {
    state: "Hover",
    appliesTo: "Pointer targets",
    expectation: "A subtle visual change confirms interactivity without being the only way to discover the action.",
  },
  {
    state: "Focus visible",
    appliesTo: "Keyboard-focusable controls",
    expectation: "A high-contrast ring remains visible and is never removed without an equivalent replacement.",
  },
  {
    state: "Pressed / active",
    appliesTo: "Buttons, toggles and disclosure controls",
    expectation: "The immediate interaction is acknowledged while preserving the control's accessible name.",
  },
  {
    state: "Selected / current",
    appliesTo: "Navigation, filters, tabs and choices",
    expectation: "Selection is exposed semantically and reinforced with more than color alone.",
  },
  {
    state: "Disabled",
    appliesTo: "Unavailable actions and form controls",
    expectation:
      "The control cannot be activated, remains legible and is accompanied by context when the reason is not obvious.",
  },
  {
    state: "Loading / busy",
    appliesTo: "Async actions and remote content",
    expectation: "Duplicate actions are blocked, progress is announced when useful and layout remains stable.",
  },
  {
    state: "Empty",
    appliesTo: "Collections and result regions",
    expectation: "The interface distinguishes no data from loading or failure and offers the next useful action.",
  },
  {
    state: "Error",
    appliesTo: "Forms, repositories and remote requests",
    expectation:
      "Plain-language recovery guidance is paired with an icon, message or status role rather than color alone.",
  },
] as const;

export const sheetSides = [
  { name: "left", use: "Primary or secondary navigation that should feel attached to the application shell." },
  { name: "right", use: "Inspectors, filters and edit forms that complement the current page." },
  { name: "top", use: "Compact global controls or time-sensitive information with a horizontal reading flow." },
  { name: "bottom", use: "Mobile-friendly actions, summaries and short focused tasks." },
] as const;

export const sheetSizes = [
  { name: "sm", use: "One decision, a short menu or a compact group of controls." },
  { name: "md", use: "Default forms and inspectors with a moderate amount of supporting content." },
  { name: "lg", use: "Multi-section tasks that still benefit from visible page context." },
  { name: "xl", use: "Complex workflows that need near-page capacity without becoming a route." },
] as const;

// Sample content for pattern demos that need a realistic media/cast shape
// (MediaCard, MediaGrid, CastList, Pill) — kept here, not invented inline in
// the page, so it reads as one deliberate demo dataset rather than scattered
// literals.
export const catalogMedia: {
  id: number;
  mediaType: "movie" | "series";
  title: string;
  overview: string;
  posterPath: null;
  backdropPath: null;
  year: number;
  rating: number;
  genres: string[];
  cast: [];
  progress?: { watched: number; total: number };
}[] = [
  {
    id: 872585,
    mediaType: "movie",
    title: "Oppenheimer",
    overview: "The story of J. Robert Oppenheimer and the making of the atomic bomb.",
    posterPath: null,
    backdropPath: null,
    year: 2023,
    rating: 8.1,
    genres: ["Drama", "History"],
    cast: [],
  },
  {
    id: 94997,
    mediaType: "series",
    title: "House of the Dragon",
    overview: "The Targaryen civil war, 200 years before the events of Game of Thrones.",
    posterPath: null,
    backdropPath: null,
    year: 2022,
    rating: 8.4,
    genres: ["Drama", "Fantasy"],
    cast: [],
    progress: { watched: 6, total: 10 },
  },
  {
    id: 84958,
    mediaType: "series",
    title: "Loki",
    overview: "The mercurial villain Loki resumes his role as the God of Mischief.",
    posterPath: null,
    backdropPath: null,
    year: 2021,
    rating: 8.2,
    genres: ["Sci-Fi", "Fantasy"],
    cast: [],
    progress: { watched: 6, total: 6 },
  },
] as const;

export const catalogCast = [
  { id: 1, name: "Cillian Murphy", character: "J. Robert Oppenheimer", profilePath: null },
  { id: 2, name: "Emily Blunt", character: "Katherine Oppenheimer", profilePath: null },
  { id: 3, name: "Matt Damon", character: "Leslie Groves", profilePath: null },
] as const;

export const catalogPills = [
  { label: "Science Fiction", movieId: 878 },
  { label: "Christopher Nolan", movieId: 525 },
  { label: "Netflix", providerId: 8 },
] as const;

// 16 episodes, first 8 watched — matches the shape EpisodeDots expects
// (Season["episodes"]) for the Signature section's live demo.
export const catalogEpisodes = Array.from({ length: 16 }, (_, index) => ({
  id: index + 1,
  seasonNumber: 2,
  episodeNumber: index + 1,
  title: `Episode ${index + 1}`,
  overview: "",
}));
export const catalogWatchedEpisodeIds = new Set(catalogEpisodes.slice(0, 8).map((episode) => episode.id));

// The one deliberate signature decision — see /design-system#signature.
// EpisodeDots (season-accordion.tsx) already looked like film-sprocket
// perforations by accident before this pass leaned into it on purpose;
// .section-rule (the eyebrow mark under every SectionHeader) got the same
// idea as a fading row of ticks instead of a plain gradient line.
export const signatureApplications = [
  {
    name: "Episode filmstrip",
    source: "components/media/detail/season-accordion.tsx",
    detail:
      'Each episode is a small perforation: a dark "unexposed" mark when unwatched, lit up in the current accent color when watched — the metaphor maps onto "watching" directly instead of decorating it.',
  },
  {
    name: "Perforation rule",
    source: "styles/index.css · .section-rule",
    detail:
      "The eyebrow mark under every SectionHeader title is a row of small ticks fading to transparent (repeating-linear-gradient + a mask), not a plain gradient hairline.",
  },
] as const;

export type ComponentCoverage = "live" | "reference" | "internal";
export type ComponentLayer = "primitive" | "pattern" | "feature" | "infrastructure";

export type ComponentInventoryItem = {
  name: string;
  source: `components/${string}.tsx`;
  group: string;
  layer: ComponentLayer;
  coverage: ComponentCoverage;
  purpose: string;
};

function component(
  name: string,
  source: ComponentInventoryItem["source"],
  group: string,
  layer: ComponentLayer,
  coverage: ComponentCoverage,
  purpose: string
): ComponentInventoryItem {
  return { name, source, group, layer, coverage, purpose };
}

export const componentInventory = [
  component(
    "AddToListButton",
    "components/library/add-to-list-button.tsx",
    "Library",
    "feature",
    "reference",
    "Adds or removes media from a user-defined collection."
  ),
  component(
    "BrowserPreviewBanner",
    "components/desktop/browser-preview-banner.tsx",
    "Desktop",
    "pattern",
    "reference",
    "Explains browser-only limitations when desktop capabilities are unavailable."
  ),
  component(
    "CommandPalette",
    "components/desktop/command-palette.tsx",
    "Desktop",
    "feature",
    "reference",
    "Provides keyboard-first navigation and global actions."
  ),
  component(
    "BootRecoveryGate",
    "components/desktop/boot-recovery-gate.tsx",
    "Desktop",
    "infrastructure",
    "internal",
    "Offers to restore the last automatic backup after the database had to be reset at startup."
  ),
  component(
    "AmbientMotionController",
    "components/layout/ambient-motion-controller.tsx",
    "Layout",
    "infrastructure",
    "internal",
    "Pauses the background breathe animation while the tab is hidden, so it doesn't keep ticking unseen."
  ),
  component(
    "AppShell",
    "components/layout/app-shell.tsx",
    "Layout",
    "infrastructure",
    "reference",
    "Defines the persistent navigation and page-content frame."
  ),
  component(
    "BrandMarkIcon",
    "components/layout/brand-mark-icon.tsx",
    "Layout",
    "primitive",
    "reference",
    "The app's icon mark — shared between the sidebar and the auth screens so the brand doesn't change identity across the sign-in boundary."
  ),
  component(
    "MilestoneCelebrationController",
    "components/layout/milestone-celebration-controller.tsx",
    "Layout",
    "infrastructure",
    "internal",
    "Celebrates a just-crossed watch milestone with confetti and a toast, wherever the triggering mutation happened."
  ),
  component(
    "MobileTabBar",
    "components/layout/mobile-tab-bar.tsx",
    "Layout",
    "pattern",
    "reference",
    "Bottom navigation for below-lg widths — primary sections plus a More sheet for the rest."
  ),
  component(
    "MotionPreferenceGate",
    "components/layout/motion-preference-gate.tsx",
    "Layout",
    "infrastructure",
    "internal",
    "Synchronizes reduced-motion preferences with the rendered application."
  ),
  component(
    "ProfileSwitcher",
    "components/layout/profile-switcher.tsx",
    "Layout",
    "pattern",
    "reference",
    "Lets the user switch the active local profile from a trigger embedded in the sidebar's account card."
  ),
  component(
    "PullToRefresh",
    "components/layout/pull-to-refresh.tsx",
    "Layout",
    "pattern",
    "live",
    "Touch-drag-to-refresh gesture wrapper for scrollable pages on touch devices."
  ),
  component(
    "RootErrorBoundary",
    "components/layout/root-error-boundary.tsx",
    "Layout",
    "infrastructure",
    "internal",
    "Catches render errors outside the router's reach and offers a reload instead of a white screen."
  ),
  component(
    "OfflineIndicator",
    "components/layout/offline-indicator.tsx",
    "Layout",
    "pattern",
    "reference",
    "Communicates loss and recovery of network connectivity."
  ),
  component(
    "SidebarNav",
    "components/layout/sidebar-nav.tsx",
    "Layout",
    "pattern",
    "reference",
    "Renders the primary desktop navigation and active-route state."
  ),
  component(
    "LanguageController",
    "components/layout/language-controller.tsx",
    "Layout",
    "infrastructure",
    "internal",
    "Keeps the interface language in line with the persisted language preference."
  ),
  component(
    "ThemeController",
    "components/layout/theme-controller.tsx",
    "Layout",
    "infrastructure",
    "internal",
    "Applies persisted theme and accent preferences to the document."
  ),
  component(
    "LibraryEditor",
    "components/library/library-editor.tsx",
    "Library",
    "feature",
    "reference",
    "Edits saved library metadata and user-specific media state."
  ),
  component(
    "ActiveFilterChips",
    "components/media/library/active-filter-chips.tsx",
    "Media",
    "pattern",
    "live",
    "Shows the current filter conditions above Library/Search results, each removable on its own."
  ),
  component(
    "AvailabilityAlertButton",
    "components/media/detail/availability-alert-button.tsx",
    "Media",
    "feature",
    "reference",
    "Creates or removes an alert for provider availability, and opens its provider editor."
  ),
  component(
    "AvailabilityAlertEditorDialog",
    "components/media/detail/availability-alert-editor-dialog.tsx",
    "Media",
    "feature",
    "reference",
    "Dialog choosing which streaming services an alert waits for: any service, your own, or a custom set."
  ),
  component(
    "ExportSeriesButton",
    "components/media/detail/export-series-button.tsx",
    "Media",
    "feature",
    "reference",
    "Exports just this series' tracking data as its own small JSON file."
  ),
  component(
    "CastList",
    "components/media/detail/cast-list.tsx",
    "Media",
    "pattern",
    "live",
    "Displays principal cast members and their character names."
  ),
  component(
    "CatalogMetadataSync",
    "components/media/detail/catalog-metadata-sync.tsx",
    "Media",
    "infrastructure",
    "internal",
    "Silently corrects a library entry's stale year/rating against this page's freshly-fetched TMDB data."
  ),
  component(
    "CatalogueBrowse",
    "components/media/discover/catalogue-browse.tsx",
    "Media",
    "pattern",
    "live",
    "Links out to genre-, platform-, and studio-filtered search results."
  ),
  component(
    "CatalogueSections",
    "components/media/discover/catalogue-sections.tsx",
    "Media",
    "pattern",
    "live",
    "Renders the shared trending/top-rated/upcoming rows used by both the home dashboard and Search's default browse state."
  ),
  component(
    "NotInterestedButton",
    "components/media/discover/not-interested-button.tsx",
    "Media",
    "feature",
    "live",
    '"Pas intéressé" — excludes a title from Watch Tonight and Home\'s recommendation rails.'
  ),
  component(
    "TodayHub",
    "components/media/home/today-hub.tsx",
    "Media",
    "pattern",
    "live",
    "Composes the home dashboard's daily cockpit — continue watching, up next, new episodes, availability, alerts, a Watch Tonight teaser, a personalized recommendation, and items needing action."
  ),
  component(
    "UpNextSection",
    "components/media/home/up-next-section.tsx",
    "Media",
    "feature",
    "reference",
    "Today Hub card for tracked series never started but ready to begin."
  ),
  component(
    "NewEpisodesSection",
    "components/media/home/new-episodes-section.tsx",
    "Media",
    "feature",
    "reference",
    "Today Hub card for a fresh episode on a show the profile is otherwise caught up on."
  ),
  component(
    "AvailableNowSection",
    "components/media/home/available-now-section.tsx",
    "Media",
    "feature",
    "reference",
    "Today Hub card listing availability alerts that just matched one of the profile's services."
  ),
  component(
    "AlertsSection",
    "components/media/home/alerts-section.tsx",
    "Media",
    "feature",
    "reference",
    "Today Hub card listing availability alerts still waiting for a provider match."
  ),
  component(
    "WatchTonightTeaserSection",
    "components/media/home/watch-tonight-teaser-section.tsx",
    "Media",
    "feature",
    "reference",
    "Today Hub teaser with a couple of Watch Tonight picks and a link into the full decision flow."
  ),
  component(
    "PersonalizedRecommendationSection",
    "components/media/home/personalized-recommendation-section.tsx",
    "Media",
    "feature",
    "reference",
    "Today Hub card grouping the because-you-liked, favorite-genre, and people-you-watch signals under one card."
  ),
  component(
    "NeedsAttentionSection",
    "components/media/home/needs-attention-section.tsx",
    "Media",
    "feature",
    "reference",
    "Today Hub card surfacing stalled series, episode backlogs and long-forgotten planned library items."
  ),
  component(
    "StalledSeriesTile",
    "components/media/home/stalled-series-tile.tsx",
    "Media",
    "feature",
    "reference",
    "Needs-attention row for a series that went quiet, with resume, pause and drop in one click."
  ),
  component(
    "CollectionProgressPanel",
    "components/media/detail/collection-progress-panel.tsx",
    "Media",
    "pattern",
    "reference",
    "Shows a TMDB collection's watched/planned/missing entries and adds the missing ones to the library."
  ),
  component(
    "LogWatchDialog",
    "components/media/tracking/log-watch-dialog.tsx",
    "Media",
    "pattern",
    "live",
    'Logs one watch with a chosen date (up to today) and an optional note — the command palette\'s "Log a watch…".'
  ),
  component(
    "EpisodeCard",
    "components/media/tracking/episode-card.tsx",
    "Media",
    "pattern",
    "reference",
    "Summarizes an episode and exposes watch-state actions."
  ),
  component(
    "EpisodeAirAndWatchDates",
    "components/media/tracking/episode-air-and-watch-dates.tsx",
    "Media",
    "pattern",
    "reference",
    "An episode's date line: the air date, and once watched the watch date with the catch-up gap."
  ),
  component(
    "FilterBar",
    "components/media/library/filter-bar.tsx",
    "Media",
    "pattern",
    "live",
    "Combines media-type filters with count-aware selection controls."
  ),
  component(
    "HideWatchedToggle",
    "components/media/library/hide-watched-toggle.tsx",
    "Media",
    "feature",
    "reference",
    "Persistent toggle that filters already-watched titles out of Discover-style surfaces and Watch Tonight."
  ),
  component(
    "ImdbLink",
    "components/media/detail/imdb-link.tsx",
    "Media",
    "pattern",
    "live",
    "Links out to a title's or person's IMDb page; renders nothing without an IMDb id."
  ),
  component(
    "ShareButton",
    "components/media/detail/share-button.tsx",
    "Media",
    "pattern",
    "live",
    "Shares a title's public TMDB page via the Web Share API, falling back to a clipboard copy with a toast."
  ),
  component(
    "KeywordChips",
    "components/media/detail/keyword-chips.tsx",
    "Media",
    "pattern",
    "live",
    "Renders a title's TMDB keywords as a chip row; renders nothing without any."
  ),
  component(
    "LibrarySections",
    "components/media/library/library-sections.tsx",
    "Media",
    "feature",
    "live",
    "Splits the /series and /movies list views into Watch next, Haven't started and Finished sections."
  ),
  component(
    "LoadMoreButton",
    "components/media/primitives/load-more-button.tsx",
    "Media",
    "pattern",
    "live",
    "Offers explicit and intersection-driven pagination."
  ),
  component(
    "MediaCard",
    "components/media/primitives/media-card.tsx",
    "Media",
    "pattern",
    "live",
    "Presents poster art, metadata and primary media actions."
  ),
  component(
    "MediaDetailsHero",
    "components/media/detail/media-details-hero.tsx",
    "Media",
    "feature",
    "reference",
    "Composes backdrop, title, synopsis and detail-page actions."
  ),
  component(
    "MediaGallery",
    "components/media/detail/media-gallery.tsx",
    "Media",
    "pattern",
    "live",
    "Backdrop thumbnail strip that opens a lightbox with prev/next navigation; renders nothing without any images."
  ),
  component(
    "MediaGrid",
    "components/media/primitives/media-grid.tsx",
    "Media",
    "pattern",
    "live",
    "Lays out responsive collections of media cards."
  ),
  component(
    "MediaList",
    "components/media/primitives/media-list.tsx",
    "Media",
    "pattern",
    "live",
    "Virtualized compact-row alternative to MediaGrid, toggled from the library page."
  ),
  component(
    "MediaListRow",
    "components/media/primitives/media-list-row.tsx",
    "Media",
    "pattern",
    "live",
    "A single compact row: poster thumbnail, title/meta, progress, and a watched toggle."
  ),
  component(
    "MediaProgressRow",
    "components/media/primitives/media-progress-row.tsx",
    "Media",
    "pattern",
    "reference",
    "Shared poster+content row for a tracked title, used by Watch Next and recently-watched rows."
  ),
  component(
    "NextEpisodeCard",
    "components/media/tracking/next-episode-card.tsx",
    "Media",
    "feature",
    "reference",
    "Highlights the next episode available to continue."
  ),
  component(
    "OnThisDaySection",
    "components/media/activity/on-this-day-section.tsx",
    "Media",
    "feature",
    "reference",
    "Opt-in Home card surfacing what was watched on this date in a past year."
  ),
  component(
    "PeopleYouWatchRails",
    "components/media/detail/people-you-watch-rails.tsx",
    "Media",
    "feature",
    "reference",
    "Discover rails built from the directors/actors the profile's completed library skews toward most."
  ),
  component(
    "PersonCard",
    "components/media/primitives/person-card.tsx",
    "Media",
    "pattern",
    "live",
    "Poster-fills-the-card person tile, shared by the People page and global search's person scope."
  ),
  component(
    "Pill",
    "components/media/primitives/pill.tsx",
    "Media",
    "primitive",
    "live",
    "Displays compact media metadata or categorical labels."
  ),
  component(
    "RatingStar",
    "components/media/primitives/rating-star.tsx",
    "Media",
    "primitive",
    "reference",
    "Shared star+number rating atom — six call sites used to hand-write the same star glyph and formatted number."
  ),
  component(
    "ActivityBarChart",
    "components/media/activity/activity-bar-chart.tsx",
    "Media",
    "pattern",
    "live",
    "Interactive bar chart with hover tooltips for the Stats page's monthly/yearly activity panels."
  ),
  component(
    "ActivityBarChartImpl",
    "components/media/activity/activity-bar-chart-impl.tsx",
    "Media",
    "pattern",
    "internal",
    "The actual recharts-backed implementation, lazy-loaded behind ActivityBarChart so the Stats route doesn't block first paint on recharts' own chunk."
  ),
  component(
    "ProgressBar",
    "components/media/primitives/progress-bar.tsx",
    "Media",
    "pattern",
    "live",
    "Visualizes bounded watch progress with an optional label and percentage."
  ),
  component(
    "ProviderAvailability",
    "components/media/detail/provider-availability.tsx",
    "Media",
    "feature",
    "reference",
    "Groups streaming, rental and purchase provider options."
  ),
  component(
    "RecommendationsPanel",
    "components/media/detail/recommendations-panel.tsx",
    "Media",
    "feature",
    "reference",
    "Displays related titles and discovery recommendations."
  ),
  component(
    "ReviewsPanel",
    "components/media/detail/reviews-panel.tsx",
    "Media",
    "pattern",
    "live",
    "Shows a title's TMDB user reviews with author, rating, and a link to the full review; renders nothing without any."
  ),
  component(
    "SavedFiltersBar",
    "components/media/library/saved-filters-bar.tsx",
    "Media",
    "pattern",
    "live",
    "Saves the current Library/Search filter state under a name and reopens it later."
  ),
  component(
    "SearchBar",
    "components/media/primitives/search-bar.tsx",
    "Media",
    "pattern",
    "live",
    "Provides a labelled search field with clear and submit behavior."
  ),
  component(
    "SeasonAccordion",
    "components/media/detail/season-accordion.tsx",
    "Media",
    "feature",
    "reference",
    "Groups episodes by season using accessible disclosure controls."
  ),
  component(
    "SectionHeader",
    "components/media/primitives/section-header.tsx",
    "Media",
    "pattern",
    "live",
    "Introduces repeated page sections with optional copy and actions."
  ),
  component(
    "Breadcrumbs",
    "components/media/primitives/breadcrumbs.tsx",
    "Media",
    "pattern",
    "live",
    "Ancestor trail (e.g. Series › Season X on SeasonPage) — each item is caller-supplied markup, not a typed route, so it stays reusable across pages."
  ),
  component(
    "SeenToggle",
    "components/media/tracking/seen-toggle.tsx",
    "Media",
    "feature",
    "reference",
    "Toggles watched state for a movie or episode."
  ),
  component(
    "SeenToggleButton",
    "components/media/tracking/seen-toggle-button.tsx",
    "Media",
    "feature",
    "live",
    "Circular 'mark as seen' toggle button for inline use in rows and cards."
  ),
  component(
    "EpisodeRatingControl",
    "components/media/tracking/episode-rating-control.tsx",
    "Media",
    "feature",
    "live",
    "Five-option 1-5 rating for an already-watched episode — emoji plus a real word label per option."
  ),
  component(
    "SmartListsPanel",
    "components/media/library/smart-lists-panel.tsx",
    "Media",
    "feature",
    "live",
    "Create/edit/delete rule-based smart lists, evaluated live against the current library."
  ),
  component(
    "StatCard",
    "components/media/primitives/stat-card.tsx",
    "Media",
    "pattern",
    "live",
    "Presents a metric, context label and optional trend."
  ),
  component(
    "TrailerPanel",
    "components/media/detail/trailer-panel.tsx",
    "Media",
    "feature",
    "reference",
    "Surfaces playable trailers and fallback messaging."
  ),
  component(
    "ViewingHeatmap",
    "components/media/activity/viewing-heatmap.tsx",
    "Media",
    "pattern",
    "live",
    "Day-of-week × hour grid of watch activity, horizontally scrollable on narrow windows."
  ),
  component(
    "YearActivityCalendar",
    "components/media/activity/year-activity-calendar.tsx",
    "Media",
    "pattern",
    "live",
    "GitHub/GitLab-style full-year contribution calendar of watch activity, one column per week."
  ),
  component(
    "WatchNextSection",
    "components/media/tracking/watch-next-section.tsx",
    "Media",
    "feature",
    "reference",
    "Composes prioritized continue-watching recommendations."
  ),
  component(
    "WeeklyAgendaSection",
    "components/media/tracking/weekly-agenda-section.tsx",
    "Media",
    "feature",
    "reference",
    "Compact 'This week' agenda of tracked releases, episodes and availability changes."
  ),
  component(
    "AddToLibraryButton",
    "components/media/tracking/add-to-library-button.tsx",
    "Media",
    "feature",
    "reference",
    "Adds or removes a title from the library."
  ),
  component(
    "AddToLibraryIconButton",
    "components/media/tracking/add-to-library-icon-button.tsx",
    "Media",
    "feature",
    "reference",
    "Compact bordered-circle counterpart to AddToLibraryButton, for list rows."
  ),
  component(
    "FavouriteButton",
    "components/media/tracking/favourite-button.tsx",
    "Media",
    "feature",
    "reference",
    "Toggles a title's favourite flag immediately, saving on its own outside LibraryEditor's form."
  ),
  component(
    "LibraryExplorer",
    "components/media/library/library-explorer.tsx",
    "Media",
    "feature",
    "live",
    "Filterable, sortable library browser shared by /library and the /movies and /series 'My list' tab."
  ),
  component(
    "MediaHubPage",
    "components/media/library/media-hub-page.tsx",
    "Media",
    "feature",
    "live",
    "Shared Series/Movies page shell (title + locked LibraryExplorer) — SeriesPage and MoviesPage just supply the icon/labels."
  ),
  component(
    "ViewModeToggle",
    "components/media/primitives/view-mode-toggle.tsx",
    "Media",
    "pattern",
    "reference",
    "Switches LibraryExplorer between grid and list view, persisted via preferences."
  ),
  component(
    "TrackingEntryRow",
    "components/media/tracking/tracking-entry-row.tsx",
    "Media",
    "feature",
    "reference",
    "Shared release/episode/availability row for TrackingList and the Today Hub's dashboard rails — optionally shows an Aired badge and, for episodes, an inline New/Aired badge plus quick-check (showAiredStatus)."
  ),
  component(
    "TrackingList",
    "components/media/tracking/tracking-list.tsx",
    "Media",
    "feature",
    "live",
    "Groups upcoming releases, episodes and availability alerts for the /tracking page."
  ),
  component(
    "TrackingCalendar",
    "components/media/tracking/tracking-calendar.tsx",
    "Media",
    "pattern",
    "reference",
    "Month-grid alternative to TrackingList's chronological view for dated (release/episode) entries, with its own month navigation."
  ),
  component(
    "AddWatchNoteDialog",
    "components/media/tracking/add-watch-note-dialog.tsx",
    "Media",
    "pattern",
    "reference",
    "Captures an optional per-watch note at the moment a movie or episode is marked watched."
  ),
  component(
    "MarkPreviousEpisodesDialog",
    "components/media/tracking/mark-previous-episodes-dialog.tsx",
    "Media",
    "pattern",
    "reference",
    "Asks whether marking an episode watched should also catch up still-unwatched earlier episodes of the same season."
  ),
  component(
    "ConfirmUnmarkDialog",
    "components/media/tracking/confirm-unmark-dialog.tsx",
    "Media",
    "pattern",
    "reference",
    "Asks for confirmation before unmarking a whole season or series, since that also clears each episode's rating and watch date."
  ),
  component(
    "WatchHistoryPanel",
    "components/media/activity/watch-history-panel.tsx",
    "Media",
    "pattern",
    "reference",
    "Lists a title's past watches that carry a note, most recent first."
  ),
  component(
    "MonthlyRecapSection",
    "components/stats/monthly-recap-section.tsx",
    "Stats",
    "pattern",
    "live",
    "Movies/episodes/time watched, top-rated title, favourite genre and biggest binge for a chosen month."
  ),
  component(
    "RewatchAnalyticsSection",
    "components/stats/rewatch-analytics-section.tsx",
    "Stats",
    "pattern",
    "live",
    "Total rewatches, rewatch share, comfort titles and rewatch activity over time."
  ),
  component(
    "PeopleStatsSection",
    "components/stats/people-stats-section.tsx",
    "Stats",
    "pattern",
    "live",
    "Ranked directors and actors who recur across the user's completed titles, linked to their person pages."
  ),
  component(
    "RatingDistributionSection",
    "components/stats/rating-distribution-section.tsx",
    "Stats",
    "pattern",
    "live",
    "Histogram of personal ratings plus average rating by month/year."
  ),
  component(
    "WatchMilestonesSection",
    "components/stats/watch-milestones-section.tsx",
    "Stats",
    "pattern",
    "live",
    "Threshold-crossing achievements (episodes, hours, completed series) based on current watch state."
  ),
  component(
    "ExportPreviewDialog",
    "components/stats/export-preview-dialog.tsx",
    "Stats",
    "pattern",
    "live",
    "Shows a Wrapped/monthly-recap/milestone card before it's saved or shared, instead of downloading it blind."
  ),
  component(
    "AboutSettings",
    "components/settings/about-settings.tsx",
    "Settings",
    "feature",
    "reference",
    "Shows app/build version (copyable) and image-cache size with a confirmed clear action."
  ),
  component(
    "AppearanceCard",
    "components/settings/appearance-card.tsx",
    "Settings",
    "feature",
    "reference",
    "Accent color, language, region, default search scope and interface toggles."
  ),
  component(
    "NotificationsCard",
    "components/settings/notifications-card.tsx",
    "Settings",
    "feature",
    "reference",
    "Notification toggles with the OS permission request and the release reminder timing."
  ),
  component(
    "ProfilesCard",
    "components/settings/profiles-card.tsx",
    "Settings",
    "feature",
    "reference",
    "Lists, creates, edits and removes profiles, with PIN protection, signed-in or offline."
  ),
  component(
    "BackupTools",
    "components/settings/backup-tools.tsx",
    "Settings",
    "feature",
    "reference",
    "Exports, imports and restores portable application data."
  ),
  component(
    "DesktopSettings",
    "components/settings/desktop-settings.tsx",
    "Settings",
    "feature",
    "reference",
    "Configures desktop integration and startup behavior."
  ),
  component(
    "SyncStatusCard",
    "components/settings/sync-status-card.tsx",
    "Settings",
    "feature",
    "reference",
    "Read-only cloud-sync status (pending/failed counts) plus a manual sync-now action."
  ),
  component(
    "AccountSettingsCard",
    "components/settings/account-settings-card.tsx",
    "Settings",
    "feature",
    "reference",
    "Change the signed-in account's email or delete the account, both through Clerk."
  ),
  component(
    "PinPromptDialog",
    "components/settings/pin-prompt-dialog.tsx",
    "Settings",
    "pattern",
    "reference",
    "Prompts for a profile's PIN before switching into it."
  ),
  component(
    "HiddenTitlesCard",
    "components/settings/hidden-titles-card.tsx",
    "Settings",
    "feature",
    "live",
    'Lists titles dismissed as "not interested", each with a Show again action.'
  ),
  component(
    "TvTimeImportCard",
    "components/settings/tvtime-import-card.tsx",
    "Settings",
    "feature",
    "reference",
    "Imports viewing history from a TV Time export."
  ),
  component(
    "TvTimeUnmatchedResolver",
    "components/settings/tvtime-unmatched-resolver.tsx",
    "Settings",
    "feature",
    "reference",
    "Lets the user search TMDB and manually match a title the automatic import couldn't resolve."
  ),
  component(
    "DegradedModeBadge",
    "components/states/degraded-mode-badge.tsx",
    "States",
    "pattern",
    "live",
    "Flags that a refetch failed but cached content is still shown, rather than blanking the page."
  ),
  component(
    "EmptyState",
    "components/states/empty-state.tsx",
    "States",
    "pattern",
    "live",
    "Explains an empty result and offers a relevant next action."
  ),
  component(
    "LoadingScreen",
    "components/states/loading-screen.tsx",
    "States",
    "pattern",
    "internal",
    "Full-screen busy indicator shown while auth session or profile resolution is in flight."
  ),
  component(
    "LoadingSkeletons",
    "components/states/loading-skeletons.tsx",
    "States",
    "pattern",
    "live",
    "Mirrors page geometry while remote content is loading."
  ),
  component(
    "LoadingState",
    "components/states/loading-state.tsx",
    "States",
    "pattern",
    "live",
    "Inline text loading notice for a page section, as opposed to a full-page skeleton or LoadingScreen."
  ),
  component(
    "PartialErrorState",
    "components/states/partial-error-state.tsx",
    "States",
    "pattern",
    "live",
    "Reports a secondary/partial fetch failure alongside otherwise-successful content, with an optional retry."
  ),
  component(
    "RemoteErrorState",
    "components/states/remote-error-state.tsx",
    "States",
    "pattern",
    "live",
    "Maps remote and local failures to contextual recovery guidance."
  ),
  component(
    "Accordion",
    "components/ui/accordion.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Provides accessible single or multiple disclosure groups."
  ),
  component(
    "AsyncActionFeedback",
    "components/ui/async-action-feedback.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Reports the result of a button-triggered async action (plain, neutral, success or error tone)."
  ),
  component(
    "Badge",
    "components/ui/badge.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Displays compact status, category or media-type information."
  ),
  component(
    "Button",
    "components/ui/button.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Expresses action hierarchy, size and risk."
  ),
  component(
    "Card",
    "components/ui/card.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Groups independent content with a shared surface recipe."
  ),
  component(
    "Checkbox",
    "components/ui/checkbox.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Toggles one item into or out of a multi-select bulk-action set."
  ),
  component(
    "ConfirmDialog",
    "components/ui/confirm-dialog.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Gates an irreversible action behind an explicit confirm/cancel choice."
  ),
  component(
    "FormField",
    "components/ui/form-field.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Composes a label with optional help/error text, wired to its control via aria-describedby."
  ),
  component(
    "Input",
    "components/ui/input.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Collects single-line text and search values."
  ),
  component(
    "Panel",
    "components/ui/panel.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Groups related content on a flat semantic surface."
  ),
  component(
    "ProfileAvatar",
    "components/ui/profile-avatar.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Renders a profile's picked avatar preset, falling back to its initial."
  ),
  component(
    "Progress",
    "components/ui/progress.tsx",
    "UI primitives",
    "primitive",
    "reference",
    "Wraps the accessible Radix progress primitive."
  ),
  component(
    "SectionNav",
    "components/ui/section-nav.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Sticky pill-style jump nav for a long id-anchored page, highlighting whichever section is in view."
  ),
  component(
    "Select",
    "components/ui/select.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Collects one value: a combobox opening a themed listbox, with the props of a native select."
  ),
  component(
    "Separator",
    "components/ui/separator.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Creates semantic horizontal or vertical separation."
  ),
  component(
    "CollapsingItem",
    "components/motion/collapsing-item.tsx",
    "Motion",
    "primitive",
    "reference",
    "A list row that folds away (height and opacity) when it leaves, letting its neighbours slide into the gap."
  ),
  component(
    "PopSwap",
    "components/motion/pop-swap.tsx",
    "Motion",
    "primitive",
    "reference",
    "Swaps one glyph for another with a small pop when its state changes; not on first show."
  ),
  component(
    "AnimatedCheck",
    "components/motion/animated-check.tsx",
    "Motion",
    "primitive",
    "reference",
    "A check mark that draws itself when turned on; coloured by currentColor."
  ),
  component(
    "AnimatedNumber",
    "components/motion/animated-number.tsx",
    "Motion",
    "primitive",
    "reference",
    "A number that rolls to its value instead of jumping; lands exactly, and never animates with motion off."
  ),
  component(
    "Dialog",
    "components/ui/dialog.tsx",
    "UI primitives",
    "primitive",
    "reference",
    "The small centred modal: portal, backdrop and panel with the shared enter/exit animation, plus title, description and footer."
  ),
  component(
    "Calendar",
    "components/ui/calendar.tsx",
    "UI primitives",
    "primitive",
    "reference",
    "Month grid for picking one day, with locale-aware weekdays, min/max and full keyboard navigation."
  ),
  component(
    "DatePicker",
    "components/ui/date-picker.tsx",
    "UI primitives",
    "primitive",
    "reference",
    "Field-style trigger opening a themed calendar; replaces the native date input. Value is a YYYY-MM-DD string."
  ),
  component(
    "Popover",
    "components/ui/popover.tsx",
    "UI primitives",
    "primitive",
    "reference",
    "Non-modal floating panel anchored to its trigger, above dialogs (z-popover)."
  ),
  component(
    "RadioGroup",
    "components/ui/radio-group.tsx",
    "UI primitives",
    "primitive",
    "reference",
    "Single choice among a few options that each need an explanation, as selectable cards with arrow-key navigation."
  ),
  component(
    "SettingToggle",
    "components/ui/setting-toggle.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Renders an on/off preference as a pressed-state button."
  ),
  component(
    "Sheet",
    "components/ui/sheet.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Provides an accessible edge-anchored modal surface."
  ),
  component(
    "Skeleton",
    "components/ui/skeleton.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Represents a single loading placeholder shape."
  ),
  component(
    "StarRating",
    "components/ui/star-rating.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Sets a 0-10 rating via five half-star-accurate stars, one keyboard stop."
  ),
  component(
    "Toast",
    "components/ui/toast.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Radix-backed toast primitives (Provider/Viewport/Root/Title/Description/Close/Action) used by Toaster."
  ),
  component(
    "Toaster",
    "components/ui/toaster.tsx",
    "UI primitives",
    "infrastructure",
    "live",
    "Mounted once at the app root; renders every toast(...) call as a stacked notification."
  ),
  component(
    "Tooltip",
    "components/ui/tooltip.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Radix-backed hover label; IconTooltip covers the common icon-only-button case in one call."
  ),
  component(
    "TagInput",
    "components/ui/tag-input.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Chip-based tag editor with an autocomplete dropdown over existing tags."
  ),
  component(
    "AvatarPicker",
    "components/ui/avatar-picker.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Emoji+swatch avatar picker shared by profile creation/edit and the cloud sign-in flow."
  ),
  component(
    "ShortcutInput",
    "components/ui/shortcut-input.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Captures a keyboard shortcut combo and displays it in platform-appropriate notation."
  ),
  component(
    "Textarea",
    "components/ui/textarea.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Collects multi-line text with shared focus and disabled states."
  ),
  component(
    "Tile",
    "components/ui/tile.tsx",
    "UI primitives",
    "primitive",
    "live",
    "Provides a compact bordered container for dense rows."
  ),
] satisfies readonly ComponentInventoryItem[];
