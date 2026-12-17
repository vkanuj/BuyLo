const { Product } = require("./models");
// Add a new file in providers/ and list it here to support one more store with an official API.
// Stores without an official API (Meesho, Myntra, ...) use verified manual listings (/api/admin/listing).
const providers = { Amazon: require("./providers/amazon"), Flipkart: require("./providers/flipkart") };
const sleep = ms => new Promise(r => setTimeout(r, ms));

exports.refreshPrices = async () => {
  const report = { updated: 0, skipped: 0, failed: 0 };
  for (const p of await Product.find()) {
    for (const pl of p.platforms) {
      const provider = providers[pl.name];

if (!provider) {
  console.log("Provider not found:", pl.name);
  report.skipped++;
  continue;
}

if (!provider.enabled()) {
  console.log("Provider disabled:", pl.name);
  report.skipped++;
  continue;
}

if (!pl.externalId) {
  console.log("Product ID missing:", p.name, pl.name);
  report.skipped++;
  continue;
}
      try {
        const r = await provider.lookup(pl, p);
        if (!r) { report.skipped++; continue; }
        Object.assign(pl, { price: r.price, mrp: r.mrp || pl.mrp, url: r.url || pl.url, source: "api", verifiedAt: new Date() });
        report.updated++;
      } catch (err) {
        report.failed++;
        console.error(`${pl.name} / ${p.name}: ${err.message}`);
      }
      await sleep(1100); // stay inside API rate limits
    }
    await p.save();
  }
  return report;
};
