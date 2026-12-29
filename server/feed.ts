import { z } from "zod";
import { normalize, digest } from "./normalize.js";
import { active, inventory, record } from "./db.js";
import { Problem, config } from "./config.js";
import { withCatalogLock } from "./importer.js";

const schema = z
  .array(
    z
      .object({
        catalogId: z.string().regex(/^(?:[1-9]\d{0,12})?$/),
        variantSku: z.string().max(100),
        title: z.string().min(1).max(400),
        category: z.string().min(1).max(80),
        price: z.string().max(30),
        url: z.string().max(1200),
        image: z.string().max(1000),
        stock: z.enum(["in", "out", "unknown", ""]),
      })
      .strict(),
  )
  .min(1)
  .max(10);

export async function importFeed(input: unknown) {
  const rows = schema.parse(input);
  if (!config.imports || !config.retention || config.retention > 720 * 3600000)
    throw new Problem("Check import and retention settings.");
  return withCatalogLock(async () => {
    let stored = 0;
    const rejected: number[] = [];
    for (const [index, r] of rows.entries()) {
      const item = normalize(
        {
          title: r.title,
          link: r.url,
          price: r.price,
          currency: "INR",
          thumbnail: r.image,
          in_stock:
            r.stock === "in" ? true : r.stock === "out" ? false : undefined,
        },
        r.category,
      );
      if (!item || !item.offers[0].url || (!r.catalogId && !r.variantSku)) {
        rejected.push(index);
        continue;
      }
      const key = digest(JSON.stringify(["feed", r.category, r.variantSku]));
      const prior = await inventory.findOne(
        r.catalogId ? { ...active(), id: Number(r.catalogId) } : { key },
        {
          projection: {
            _id: 0,
            id: 0,
            history: 0,
            views: 0,
            expires: 0,
            createdAt: 0,
            updatedAt: 0,
          },
        },
      );
      if (
        (r.catalogId && !prior) ||
        (prior && (prior.name !== r.title || prior.category !== r.category)) ||
        (!prior &&
          (await inventory.findOne({
            ...active(),
            name: r.title,
            category: r.category,
          })))
      ) {
        rejected.push(index);
        continue;
      }
      const offer = { ...item.offers[0], feed: true };
      if (prior) {
        if (await record({ ...prior, offers: [offer] })) stored++;
        else rejected.push(index);
      } else {
        await record({
          ...item,
          source: "feed",
          key,
          externalId: key,
          offers: [offer],
        });
        stored++;
      }
    }
    return { stored, rejected };
  });
}
