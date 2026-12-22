// Generates the favicon + PWA icons from the pixel cat.
// Run: node --experimental-strip-types scripts/make-icons.ts && then rsvg-convert (see README)
import { writeFileSync } from "node:fs";
import { catSvg } from "../src/lib/cat.ts";

const LIME = "#f6c6d8";
writeFileSync("src/app/icon.svg", catSvg("happy", 64, LIME, 2));
writeFileSync("public/icon-any.svg", catSvg("happy", 512, LIME, 2));
// Maskable icons need extra padding so the cat stays inside the safe zone.
writeFileSync("public/icon-maskable.svg", catSvg("happy", 512, LIME, 5));
