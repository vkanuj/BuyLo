// Amazon Creators API (Associates Central > Creators API). Needs an approved Associates account.
const e = process.env;
let cache = { token: null, exp: 0 };
exports.name = "Amazon";
exports.enabled = () => Boolean(e.AMAZON_CREDENTIAL_ID && e.AMAZON_CREDENTIAL_SECRET && e.AMAZON_PARTNER_TAG && e.AMAZON_TOKEN_URL);

async function getToken() {
  if (cache.token && Date.now() < cache.exp) return cache.token;
  const res = await fetch(e.AMAZON_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ grant_type: "client_credentials", client_id: e.AMAZON_CREDENTIAL_ID, client_secret: e.AMAZON_CREDENTIAL_SECRET, scope: e.AMAZON_SCOPE || "creatorsapi::default" })
  });
  if (!res.ok) throw new Error("Amazon token " + res.status);
  const data = await res.json();
  cache = { token: data.access_token, exp: Date.now() + (data.expires_in - 60) * 1000 };
  return cache.token;
}

exports.search = async q => {
  const res = await fetch("https://creatorsapi.amazon/catalog/v1/searchItems", {
    method: "POST",
    headers: { Authorization: "Bearer " + (await getToken()), "x-marketplace": e.AMAZON_MARKETPLACE || "www.amazon.in", "Content-Type": "application/json" },
    body: JSON.stringify({ partnerTag: e.AMAZON_PARTNER_TAG, keywords: q, itemCount: 10, resources: ["itemInfo.title", "images.primary.large", "offersV2.listings.price"] })
  });
  if (!res.ok) throw new Error("Amazon API " + res.status);
  return ((await res.json()).searchResult?.items || []).map(i => {
    const price = i.offersV2?.listings?.[0]?.price;
    return {
      title: i.itemInfo?.title?.displayValue, store: "Amazon", url: i.detailPageURL,
      image: i.images?.primary?.large?.url, price: price?.money?.amount, mrp: price?.savingBasis?.money?.amount
    };
  });
};
