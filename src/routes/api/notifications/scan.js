import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { getCatalogCard, listCatalogSets } from "@/lib/catalog.server";
import { formatMoney } from "@/lib/format";
import { BASE_CURRENCY, convertAmount, isSupportedCurrency } from "@/lib/money";
import { exchangeRates } from "@/lib/rates.server";

/**
 * Daily collector alert scan. Called by the "Collector Alerts" workflow, so the
 * caller is an app admin; nothing else may run it.
 *
 * Writes one Notification per user, scoped by user_id, and only for things the
 * user has opted into. Each alert carries a dedupe_key so a set release or a
 * price move is reported once.
 */

const DAY = 86_400_000;
const RELEASE_LOOKBACK_DAYS = 21;
const RELEASE_LOOKAHEAD_DAYS = 14;
const MAX_RELEASE_ALERTS = 3;
const MAX_PRICE_CHECKS = 20;
const MAX_PUSH_PER_USER = 3;
const MAX_USERS = 200;

const asArray = (value) => (Array.isArray(value) ? value : value?.items || []);

const marketPrice = (card) => {
  const value = card?.pricing?.tcgplayer?.market;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
};

const dayLabel = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "soon";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
};

export const Route = createFileRoute("/api/notifications/scan")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      POST: async ({ context }) => {
        if (context.user?.role !== "admin") {
          return Response.json({ error: "Forbidden" }, { status: 403 });
        }

        const service = context.getBase44().asServiceRole;
        const now = Date.now();
        const today = new Date(now).toISOString().slice(0, 10);

        const [usersRaw, profilesRaw] = await Promise.all([
          service.entities.User.list(),
          service.entities.UserProfile.list(),
        ]);
        const users = asArray(usersRaw).slice(0, MAX_USERS);
        const profileByOwner = new Map(asArray(profilesRaw).map((entry) => [entry.created_by_id, entry]));

        let sets = [];
        let catalogError = null;
        try {
          sets = await listCatalogSets();
        } catch (error) {
          sets = [];
          catalogError = error?.message || "The catalogue provider is unavailable";
        }
        const recentSets = sets
          .filter((set) => set?.releaseDate)
          .filter((set) => {
            const released = new Date(set.releaseDate).getTime();
            if (Number.isNaN(released)) return false;
            return (
              released >= now - RELEASE_LOOKBACK_DAYS * DAY &&
              released <= now + RELEASE_LOOKAHEAD_DAYS * DAY
            );
          })
          .slice(0, MAX_RELEASE_ALERTS);

        // Prices are stored in US dollars; alert text uses each collector's currency.
        const rates = await exchangeRates();

        let created = 0;
        let pushed = 0;
        let pushFailures = 0;
        let pushError = null;
        const errors = [];

        for (const user of users) {
          try {
            const profile = profileByOwner.get(user.id) || {};
            const wantsReleases = profile.notify_new_releases !== false;
            const wantsValues = profile.notify_value_changes !== false;
            const wantsPush = profile.notify_push === true;
            const threshold =
              Number(profile.value_alert_percent) > 0 ? Number(profile.value_alert_percent) : 15;
            const currency = isSupportedCurrency(profile.currency) ? profile.currency : BASE_CURRENCY;
            const showMoney = (usd) => {
              const converted = convertAmount(usd, BASE_CURRENCY, currency, rates?.rates);
              return converted == null ? formatMoney(usd, BASE_CURRENCY) : formatMoney(converted, currency);
            };

            const existing = asArray(
              await service.entities.Notification.filter({ user_id: user.id }, { limit: 200 })
            );
            const seen = new Set(existing.map((entry) => entry.dedupe_key).filter(Boolean));
            const drafts = [];

            if (wantsReleases) {
              for (const set of recentSets) {
                const key = `release:${set.id}`;
                if (seen.has(key)) continue;
                const released = new Date(set.releaseDate).getTime();
                const upcoming = released > now;
                drafts.push({
                  type: "new_release",
                  title: upcoming
                    ? `${set.name} releases ${dayLabel(set.releaseDate)}`
                    : `${set.name} is out now`,
                  body: upcoming
                    ? `A new ${set.series || "Pokémon"} set with ${set.total || set.printedTotal || "new"} cards. See the checklist before release day.`
                    : `${set.series || "Pokémon"} · ${set.total || set.printedTotal || "new"} cards. Check which ones you still need.`,
                  link: `/sets/${set.id}`,
                  image_url: set.logo || null,
                  dedupe_key: key,
                  payload: { set_id: set.id },
                });
              }
            }

            if (wantsValues) {
              const items = asArray(
                await service.entities.InventoryItem.filter(
                  { created_by_id: user.id, status: { $in: ["owned", "for_trade", "for_sale"] } },
                  { limit: 60, sort: "-market_value" }
                )
              );
              const candidates = items
                .filter((item) => item.catalog_id && Number(item.market_value) > 0)
                .slice(0, MAX_PRICE_CHECKS);

              const updates = [];
              for (const item of candidates) {
                const key = `value:${item.id}:${today}`;
                if (seen.has(key)) continue;

                let current = null;
                try {
                  current = marketPrice(await getCatalogCard(item.catalog_id));
                } catch {
                  current = null;
                }
                if (current == null) continue;

                const previous = Number(item.market_value);
                const change = ((current - previous) / previous) * 100;
                if (Math.abs(change) < threshold) continue;

                const up = change > 0;
                drafts.push({
                  type: up ? "value_spike" : "value_drop",
                  title: `${item.title} ${up ? "up" : "down"} ${Math.abs(Math.round(change))}%`,
                  body: `${showMoney(previous)} to ${showMoney(current)} at market. You hold ${item.quantity || 1}.`,
                  link: `/items/${item.id}`,
                  image_url: item.image_url || null,
                  dedupe_key: key,
                  payload: { item_id: item.id, from: previous, to: current },
                });
                updates.push({
                  id: item.id,
                  market_value: current,
                  market_value_updated: new Date().toISOString(),
                });
              }

              if (updates.length) await service.entities.InventoryItem.bulkUpdate(updates);
            }

            if (!drafts.length) continue;

            const saved = asArray(
              await service.entities.Notification.bulkCreate(
                drafts.map((draft) => ({ ...draft, user_id: user.id, read: false }))
              )
            );
            created += saved.length;

            if (wantsPush && saved.length) {
              for (const notification of saved.slice(0, MAX_PUSH_PER_USER)) {
                try {
                  await service.integrations.Core.SendPushNotification({
                    user_id: user.id,
                    title: notification.title,
                    content: notification.body || notification.title,
                    action_url: notification.link || null,
                  });
                  pushed += 1;
                } catch (error) {
                  pushFailures += 1;
                  pushError = error?.message || "Push delivery failed";
                }
              }
            }
          } catch (error) {
            errors.push({ user: user.id, message: error?.message || "Scan failed" });
          }
        }

        return Response.json({
          ok: true,
          users: users.length,
          catalog_sets: sets.length,
          catalog_error: catalogError,
          newest_release: sets[0]?.releaseDate || null,
          releases_checked: recentSets.length,
          created,
          pushed,
          push_failures: pushFailures,
          push_error: pushError,
          errors,
        });
      },
    },
  },
});