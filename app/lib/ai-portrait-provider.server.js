import sharp from "sharp";

/**
 * @typedef {Object} PortraitVariant
 * @property {Buffer} buffer
 * @property {string} mime
 */

/**
 * @typedef {Object} AiPortraitProvider
 * @property {(input: { photo: Buffer, mime: string, scene: string }) => Promise<PortraitVariant[]>} generate
 */

// TODO(seedream): swap this for a real call to OpenArt Seedream 4.0/4.5 once José shares the
// API key + provider (OpenArt vs. fal.ai vs. Replicate). Keep the `generate` signature the same
// so nothing else in the pipeline (route, watermarking, storage) needs to change.
const SCENE_TINTS = {
  paris: { r: 200, g: 120, b: 60 },
  provence: { r: 120, g: 140, b: 90 },
};

function tintFor(scene) {
  return SCENE_TINTS[scene] ?? { r: 150, g: 150, b: 150 };
}

/** @type {AiPortraitProvider} */
export const mockAiPortraitProvider = {
  async generate({ photo, scene }) {
    // Simulate generation latency so the storefront loading state is exercised in demos.
    await new Promise((resolve) => setTimeout(resolve, 1200));

    const { r, g, b } = tintFor(scene);
    const variantSpecs = [
      { modulate: { brightness: 1, saturation: 1.15 }, tint: { r, g, b } },
      { modulate: { brightness: 1.08, saturation: 0.9 }, tint: { r: b, g: r, b: g } },
    ];

    const variants = await Promise.all(
      variantSpecs.map(async (spec) => {
        const buffer = await sharp(photo)
          .resize(1024, 1024, { fit: "cover" })
          .modulate(spec.modulate)
          .tint(spec.tint)
          .jpeg({ quality: 90 })
          .toBuffer();
        return { buffer, mime: "image/jpeg" };
      }),
    );

    return variants;
  },
};

export function getAiPortraitProvider() {
  return mockAiPortraitProvider;
}
