import { authenticate } from "../shopify.server";
import db from "../db.server";
import { getAiPortraitProvider } from "../lib/ai-portrait-provider.server";
import { watermarkImage } from "../lib/watermark.server";

const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

export async function action({ request }) {
  const { session } = await authenticate.public.appProxy(request);
  if (!session) {
    return Response.json({ error: "unknown_shop" }, { status: 401 });
  }

  if (request.method !== "POST") {
    return Response.json({ error: "method_not_allowed" }, { status: 405 });
  }

  const formData = await request.formData();
  const scene = formData.get("scene")?.toString();
  const photo = formData.get("photo");

  if (!scene) {
    return Response.json({ error: "missing_scene" }, { status: 400 });
  }
  if (!(photo instanceof File)) {
    return Response.json({ error: "missing_photo" }, { status: 400 });
  }
  if (photo.size > MAX_PHOTO_BYTES) {
    return Response.json({ error: "photo_too_large" }, { status: 400 });
  }

  const sourceBuffer = Buffer.from(await photo.arrayBuffer());

  const job = await db.portraitJob.create({
    data: {
      shop: session.shop,
      scene,
      status: "pending",
      sourceImage: sourceBuffer,
      sourceMime: photo.type || "image/jpeg",
    },
  });

  try {
    const provider = getAiPortraitProvider();
    const variants = await provider.generate({
      photo: sourceBuffer,
      mime: photo.type || "image/jpeg",
      scene,
    });

    await Promise.all(
      variants.map(async (variant) => {
        const watermarked = await watermarkImage(variant.buffer);
        return db.portraitPreview.create({
          data: {
            jobId: job.id,
            mime: variant.mime,
            clean: variant.buffer,
            watermarked,
          },
        });
      }),
    );

    await db.portraitJob.update({
      where: { id: job.id },
      data: { status: "ready" },
    });
  } catch (error) {
    console.error("[portrait] generation failed", error);
    await db.portraitJob.update({
      where: { id: job.id },
      data: { status: "error", errorMessage: String(error?.message ?? error) },
    });
  }

  return Response.json({ jobId: job.id });
}
