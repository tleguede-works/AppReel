import { z } from "zod";

/** A text matcher: plain string, or `/pattern/flags` for a regular expression. */
const matcher = z.string().min(1);

export const targetSchema = z.union([
  z.strictObject({ role: z.string().min(1), name: matcher.optional(), nth: z.int().min(0).optional() }),
  z.strictObject({ label: matcher, nth: z.int().min(0).optional() }),
  z.strictObject({ text: matcher, nth: z.int().min(0).optional() }),
]);
export type Target = z.infer<typeof targetSchema>;

export const ACTIONS = ["goto", "click", "point", "type", "select", "scroll", "waitFor", "wait"] as const;
export type ActionName = (typeof ACTIONS)[number];

const stepSchema = z
  .strictObject({
    say: z.string().min(1).optional(),
    /** Camera on this step: false keeps the whole page, a number forces the zoom level. */
    zoom: z.union([z.boolean(), z.number().min(1).max(2.5)]).optional(),
    goto: z.string().min(1).optional(),
    click: targetSchema.optional(),
    point: targetSchema.optional(),
    type: z
      .strictObject({ target: targetSchema, text: z.string(), delay: z.int().min(0).max(500).optional() })
      .optional(),
    select: z.strictObject({ target: targetSchema, value: z.string() }).optional(),
    scroll: z
      .union([z.strictObject({ to: targetSchema }), z.strictObject({ by: z.int() })])
      .optional(),
    waitFor: targetSchema.optional(),
    wait: z.int().min(0).max(60_000).optional(),
  })
  .superRefine((step, ctx) => {
    const present = ACTIONS.filter((a) => step[a] !== undefined);
    if (present.length !== 1) {
      ctx.addIssue({
        code: "custom",
        message:
          present.length === 0
            ? `une étape doit avoir une action parmi : ${ACTIONS.join(", ")}`
            : `une étape ne peut avoir qu'une action, trouvé : ${present.join(", ")}`,
      });
    }
  });
export type RawStep = z.infer<typeof stepSchema>;

/** Transitions into a scene; the template picks one when the scene names none. */
export const TRANSITIONS = ["fade", "push", "slide", "zoom", "wipe", "circle", "black"] as const;
export type Transition = (typeof TRANSITIONS)[number];
const transition = z.enum(TRANSITIONS).optional();

const cardSceneSchema = z.strictObject({
  card: z.enum(["title", "end", "text", "chapter"]),
  id: z.string().regex(/^[a-z0-9-]+$/).optional(),
  transition,
  heading: z.string().min(1),
  subheading: z.string().optional(),
  say: z.string().min(1).optional(),
});

const appSceneSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/, "identifiant en minuscules, chiffres et tirets"),
  chapter: z.string().min(1).optional(),
  transition,
  steps: z.array(stepSchema).min(1),
});

const sceneSchema = z.union([cardSceneSchema, appSceneSchema]);

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "couleur au format #RRGGBB");

export const themeSchema = z.strictObject({
  brandName: z.string().optional(),
  logo: z.string().optional(),
  colors: z
    .strictObject({
      background: hexColor.default("#F7F5F0"),
      surface: hexColor.default("#FFFFFF"),
      text: hexColor.default("#1B1A17"),
      muted: hexColor.default("#5B574F"),
      accent: hexColor.default("#E0484E"),
      onAccent: hexColor.default("#FFFFFF"),
    })
    .prefault({}),
  fonts: z
    .strictObject({
      heading: z.string().default("Georgia, 'Times New Roman', serif"),
      body: z.string().default("'Segoe UI', Roboto, Helvetica, Arial, sans-serif"),
      files: z.array(z.strictObject({ family: z.string(), path: z.string(), weight: z.string().optional() })).default([]),
    })
    .prefault({}),
  /** How the application is framed: a browser window on a backdrop, a plain window, or full frame. */
  window: z.enum(["browser", "plain", "none"]).default("browser"),
  music: z
    .strictObject({
      /** auto: a track composed by appreel for the video; none: no music; otherwise an audio file. */
      track: z.string().default("auto"),
      /** Level relative to the default: 0.5 halves it, 2 doubles it. */
      volume: z.number().min(0).max(4).default(1),
    })
    .prefault({}),
  /** Clicks, keystrokes and transition whooshes. */
  sounds: z.boolean().default(true),
});
export type Theme = z.infer<typeof themeSchema>;

export const scenarioSchema = z.strictObject({
  video: z.strictObject({
    title: z.string().min(1),
    template: z.enum(["promo", "tutorial"]).default("promo"),
    formats: z.array(z.enum(["16:9"], { error: "seul le format 16:9 existe en v0.1" })).min(1).default(["16:9"]),
    lang: z.string().default("fr"),
    voice: z.string().default("fr-FR-DeniseNeural"),
    rate: z.number().min(0.5).max(2).default(1),
  }),
  app: z.strictObject({
    baseUrl: z.url(),
    viewport: z
      .strictObject({ width: z.int().min(320).max(3840), height: z.int().min(320).max(2160) })
      .default({ width: 1600, height: 900 }),
    /** Pixel density of the recording: 2 films a 1600×900 page at 3200×1800, so zooms stay sharp. */
    scale: z.number().min(1).max(3).default(2),
    locale: z.string().optional(),
    setup: z
      .strictObject({
        cookies: z
          .array(z.strictObject({ name: z.string(), value: z.string(), domain: z.string(), path: z.string().default("/") }))
          .default([]),
        dismiss: z.array(targetSchema).default([]),
      })
      .prefault({}),
  }),
  theme: z.union([z.string(), themeSchema]).optional(),
  scenes: z.array(sceneSchema).min(1),
});
export type ScenarioInput = z.input<typeof scenarioSchema>;
export type RawScenario = z.infer<typeof scenarioSchema>;
