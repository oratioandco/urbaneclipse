# Server capacity before the press launch, 2026-12-18

How many visitors at once the live server (static nginx in Coolify on a Hetzner cax21: 4 ARM
vCPU, 8 GB) takes, and what to do if that is not enough. Issue #8. Nothing on the server was
changed and production was not load-tested.

## Short answer

- **The first limit is the CPU, not bandwidth.** nginx gzips every city tile again on every
  request (`gzip on` covers `application/octet-stream`, and no `.gz` files sit beside the tiles).
  With 4 CPUs busy, a cold visit to `/plan/` costs about 1.5 CPU-seconds.
- **Today, about 50 to 80 new `/plan/` visitors a minute** (3,000 to 5,000 an hour) on the cax21,
  estimated from 130 to 160 a minute measured on 4 x86 cores. Beyond that nothing breaks
  (0 errors at 64 visitors at once), but `/plan/` gets slow: the city loads in 10 to 20 s
  instead of 1 to 3 s.
- **Visitors who only read the home page are about ten times cheaper** (5.8 MB, mostly one
  video that nginx sends without compressing it again).
- **Pre-compressed city files (`gzip_static`) give 4x:** 580 to 630 cold visits a minute on the
  same 4 cores. Then bandwidth is the limit, at about 400 a minute if the server's port gives
  1 Gbit/s.
- **Traffic quota is no issue:** 20 TB a month in the cax21 price covers about a million cold
  visits.

## A cold first visit (measured on the live site)

One fresh headless Chrome (empty cache), home page first, then `/plan/`, on 2026-12-18.
`scripts/load/first-visit.mjs`. This is one visit by one browser, not a load test.

| | Phone (390x844) | Desktop (1440x900) |
|---|---:|---:|
| Home: requests / transfer | 25 / 5.8 MB | 25 / 5.8 MB |
| of which the hero video `media/berlin-day.mp4` | 4.2 MB | 4.2 MB |
| of which the viewshed files | 1.2 MB | 1.2 MB |
| `/plan/` after home: requests / transfer | 420 / 12.6 MB | 430 / 17.2 MB |
| of which city tiles | 387 / 8.0 MB | 397 / 12.6 MB |
| of which trees | 2.5 MB | 2.5 MB |
| of which city start-up files (manifest, map, roads, streets, terrain) | 1.8 MB | 1.8 MB |
| of which JavaScript, CSS, HTML, images | 0.3 MB | 0.3 MB |
| **Whole visit, our server** | **445 requests, 18.4 MB** | **455 requests, 23.0 MB** |
| Other servers (the forecast, `api.open-meteo.com`) | 6 requests, 10 KB | the same |

- All city files arrive gzipped from nginx (12.3 of 12.3 MB on the phone), compressed on the fly.
  Unpacked, the files of a phone visit are 25 MB.
- Cache headers are right for capacity: hashed scripts are cached for a year and `/city/` for
  30 days under `?v=`. Two small gaps that do not matter for a launch: `berlin-day.mp4` and the
  `/viewshed/*.bin` files are `no-cache`, so a returning visitor sends one conditional request
  for each.

## Load test on a local copy of the container

The repo's `Dockerfile` built locally (x86), started with `--cpus=4 --memory=8g` like the cax21,
with the 432 city files the two visits above fetched (copied once from the live site) mounted on
`/city/`. `scripts/load/replay.mjs` replays the recorded visit's requests as many visitors at
once, each with six requests in flight like a browser, asking for gzip. Each run is 30 s; the
load generator ran on the same machine (Ryzen AI 5 330, 8 cores).

| Visit | nginx as deployed | Visitors at once | Cold visits / minute | Throughput | One visit takes (median / p95) | nginx CPU |
|---|---|---:|---:|---:|---:|---:|
| Phone, home + `/plan/` | gzip on the fly | 8 | 164 | 450 Mbit/s | 2.7 / 4.0 s | 4 cores full |
| | | 16 | 156 | 457 Mbit/s | 5.3 / 8.5 s | 4 cores full |
| | | 32 | 140 | 466 Mbit/s | 10.8 / 16.8 s | 4 cores full |
| | | 64 | 134 | 542 Mbit/s | 21.4 / 29.3 s | 4 cores full |
| Desktop, home + `/plan/` | gzip on the fly | 16 | 128 | 464 Mbit/s | 6.5 / 9.4 s | 4 cores full |
| Home only | gzip on the fly | 16 | 1,398 | 1,097 Mbit/s | 0.7 / 1.0 s | 4 cores full |
| Phone, home + `/plan/` | **`gzip_static on`, `.gz` beside each city file** | 16 | **623** | 1,684 Mbit/s | 1.2 / 4.2 s | 4 cores full |
| | | 32 | **632** | 1,751 Mbit/s | 2.8 / 4.1 s | 4 cores full |
| Desktop, home + `/plan/` | `gzip_static on` | 16 | 584 | 1,930 Mbit/s | 1.5 / 2.5 s | 4 cores full |

No run had an error. Throughput stays flat as visitors are added, and the 4 cores stay full:
the CPU is the ceiling. With the same bytes going out, pre-compressed files move four times as
many visits. The `.gz` files were made with `gzip -5`, the level nginx uses, so the transfer per
visit stays the same.

## From these numbers to the cax21 (estimate, not measured)

| | Trust |
|---|---|
| Bytes and requests per visit | Exact for 2026-12-18 (city `?v=2`). Other start views fetch other tiles; the desktop view is the heavier of the two |
| Visits per minute on 4 x86 cores | Measured, repeatable to about 10% |
| The same on the cax21 | **Estimate.** Its cores are Ampere Altra (ARM Neoverse N1), slower than a Zen 5 core at zlib, and Traefik's TLS and HTTP/2 run on the same 4 cores (the local test was plain HTTP). Planned with a factor of 2 to 3 lower: **today 50 to 80, with `gzip_static` 200 to 300 cold `/plan/` visits a minute** |
| Bandwidth | Hetzner does not publish a port speed for cloud servers. At 1 Gbit/s, a phone visit (18.4 MB) allows about 400 a minute and home-only visits (5.8 MB) about 1,300 |
| Traffic quota | 20 TB a month included in the EU, then about €1 per TB (Hetzner's figure, check the price page). 20 TB is about 1.1 million cold phone visits |

To check the estimate without touching production: run the same container on a spare cax21 for
an hour (about €0.01) and point `replay.mjs` at it from a second server in the same location.

## What a press day needs, and what to do

A magazine article sends most readers in the first hours. 50 new `/plan/` visitors a minute is
3,000 an hour, every minute of that hour. Some readers stay on the home page and cost a tenth.

| Option | What it buys | Cost |
|---|---|---|
| **Fine as is** | Enough for a small or mid-sized article (up to a few thousand readers in the first hour). Above that, `/plan/` slows down but does not fail | €0 |
| **Recommended before the launch: pre-compress the city files** (`gzip_static on;` in `nginx.conf`, a `.gz` beside each file on the `/city/` volume, written by `scripts/miniature/build_city.mjs` or one `gzip -k -5` run on the server) | 4x the visits on the same server (measured locally); bandwidth becomes the limit | €0; about an hour of work and one volume upload, with a check that `?v=` stays the same |
| A bigger server for the launch week (CAX31 or CAX41, 8 or 16 cores) | 2x or 4x the CPU, same bandwidth question | A few euros for the week, billed hourly |
| **A CDN in front** (for example Bunny, $0.01 per GB in Europe) | The server only fills the CDN's cache; capacity stops being our problem | About $0.18 per 1,000 cold phone visits, so about $18 for 100,000 visits. Needs a DNS change and a pull zone |

Recommendation: do `gzip_static` before the press goes out (it is free and removes the first
limit). Add a CDN only if a large outlet runs the story or the launch is expected to bring more
than about 10,000 readers in the first hour.

## How to repeat this

```sh
# 1. One cold visit on the live site (read-only, one browser)
node scripts/load/first-visit.mjs https://urbaneclipse.oratio.co phone --out=/tmp/ue/phone.json
node scripts/load/first-visit.mjs https://urbaneclipse.oratio.co desktop --out=/tmp/ue/desktop.json

# 2. The city files those visits fetched, into /tmp/ue/city (one more visit's worth of reads)
node scripts/load/fetch-city.mjs https://urbaneclipse.oratio.co /tmp/ue/city /tmp/ue/phone.json /tmp/ue/desktop.json

# 3. A local container, 4 CPUs like the cax21
docker build -t ue-capacity:local .
docker run -d --rm --name ue-load --cpus=4 --memory=8g -p 127.0.0.1:18080:80 \
  -v /tmp/ue/city:/usr/share/nginx/html/city:ro ue-capacity:local

# 4. The load test (refuses the live hostnames)
node scripts/load/replay.mjs http://127.0.0.1:18080 /tmp/ue/phone.json --visitors=16 --seconds=30 --procs=4
docker stats --no-stream ue-load      # in a second shell while it runs
docker stop ue-load
```

For the `gzip_static` variant, run `find city -type f -exec gzip -k -5 {} \;` on a copy of the
files and mount an `nginx.conf` with `gzip_static on;` next to `gzip on;`.
