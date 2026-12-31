import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { CLIPS } from "./lib/screens";
import { sections } from "./lib/docs";

export const collections = {
  docs: defineCollection({
    loader: glob({ base: "./src/content/docs", pattern: "*.md" }),
    schema: z.object({
      title: z.string(),
      description: z.string(),
      section: z.enum(sections),
      clip: z.enum(CLIPS.map(clip => clip.file)).optional(),
      order: z.number().int(),
    }),
  }),
};
