# Idea board backend

A Cloudflare Worker with a D1 database. It stores ideas and reactions, enforces the limits, and serves the private list at `/admin`.

## Set up (once)

Run these from the `backend` folder.

1. Make a free account at cloudflare.com, then sign in: `npx wrangler login`
2. Make the database: `npx wrangler d1 create ohmie-ideas`. If it offers to edit the config, say no. Copy the `database_id` it prints into `wrangler.toml`.
3. Make the tables: `npx wrangler d1 execute ohmie-ideas --remote --file schema.sql`
4. Put it online: `npx wrangler deploy`. Note the `https://ohmie-ideas.....workers.dev` address it prints.
5. Set the key for the private list: `npx wrangler secret put ADMIN_KEY`. Use a long random one (20 characters or more) from a password manager. It must never go in a file here.
6. Put the address in `IDEAS_API` in `emilee-chen.html`, with no slash at the end, then run `py build.py`.

The private list is at that address plus `/admin`.

## Rules

- The board shows the five ideas with the most reactions, counted by people. Newer ideas win ties.
- "Site shows: Only approved" on the private list switches to approved ideas only. "Hide" takes an idea off the site either way.
- One idea per visitor every 3 hours (`WAIT_HOURS`), five per network in that time, 200 a day in total. No links.
- Network addresses are only stored scrambled, and are wiped after a day for ideas and 30 days for reactions. The wipe runs when someone sends an idea.
- If the site moves to its own domain, add it to `SITES` in `wrangler.toml` and deploy again.
