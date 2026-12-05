/*
 * The diffusion math shared by every animated element on the site.
 *   Images:  x_t = sqrt(ᾱ_t) · x_0 + sqrt(1 − ᾱ_t) · ε     (Gaussian diffusion)
 *   Text:    token i is visible once ᾱ_t >= u_i, u_i ~ U(0, 1)   (masked diffusion)
 * Both use the cosine schedule, so at any t the image and the text carry the
 * same fraction of signal.
 */
import { randomSource } from "./text";

const S = 0.008; // cosine-schedule offset (Nichol & Dhariwal, 2021)
const f = (x: number) => Math.cos(((x + S) / (1 + S)) * (Math.PI / 2)) ** 2;
export const alphaBar = (t: number) => f(t) / f(0);

export const easeInOut = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);

/** Standard normal samples from a seeded PRNG (Box–Muller). */
export function gaussians(n: number, seed: number): Float32Array {
  const rand = randomSource(seed);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = Math.max(rand(), 1e-7);
    out[i] = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
  }
  return out;
}

/**
 * Renders x_t for one image into a canvas. `paint` draws the clean frame x_0
 * (the caller decides how the image sits in the box); until `capture()` runs,
 * draw() shows pure noise. One ε per pixel gives monochrome grain.
 */
export class GaussianCanvas {
  readonly w: number;
  readonly h: number;
  private ctx: CanvasRenderingContext2D;
  private eps: Float32Array;
  private x0?: Float32Array;
  private frame: ImageData;

  constructor(
    readonly canvas: HTMLCanvasElement,
    cssWidth: number,
    cssHeight: number,
    seed: number,
    maxWidth = 520,
  ) {
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    this.w = Math.max(1, Math.min(Math.round(cssWidth * scale), maxWidth));
    this.h = Math.max(1, Math.round((this.w * cssHeight) / cssWidth));
    canvas.width = this.w;
    canvas.height = this.h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("no 2d context");
    this.ctx = ctx;
    this.eps = gaussians(this.w * this.h, seed);
    this.frame = ctx.createImageData(this.w, this.h);
  }

  capture(paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
    paint(this.ctx, this.w, this.h);
    const px = this.ctx.getImageData(0, 0, this.w, this.h).data;
    const x0 = new Float32Array(this.w * this.h * 3);
    for (let i = 0, j = 0; i < px.length; i += 4, j += 3)
      for (let c = 0; c < 3; c++) x0[j + c] = px[i + c] / 127.5 - 1;
    this.x0 = x0;
    this.draw(1); // painting x_0 was only to read it; never leave it on screen
  }

  draw(t: number) {
    const ab = this.x0 ? alphaBar(t) : 0;
    const a = Math.sqrt(ab);
    const b = Math.sqrt(1 - ab);
    const out = this.frame.data;
    const x0 = this.x0;
    for (let i = 0, j = 0, k = 0; i < out.length; i += 4, j += 3, k++) {
      const n = b * this.eps[k] + 1;
      out[i] = ((x0 ? a * x0[j] : 0) + n) * 127.5;
      out[i + 1] = ((x0 ? a * x0[j + 1] : 0) + n) * 127.5;
      out[i + 2] = ((x0 ? a * x0[j + 2] : 0) + n) * 127.5;
      out[i + 3] = 255;
    }
    this.ctx.putImageData(this.frame, 0, 0);
  }
}
