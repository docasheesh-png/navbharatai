# NavBharatAI production image.
#
# WHY THIS IS A MULTI-STAGE BUILD (2026-08-04). It used to be a single `FROM node:22` stage, so the
# image we shipped to Cloud Run contained the ENTIRE Debian build environment — compilers, git, python,
# the Go toolchain, every devDependency, and the whole source tree — none of which runs in production.
# The first Trivy scan that actually executed (the scanner had been silently dead for months; see
# PROGRESS 2026-08-04) failed on a CRITICAL CVE, with a long tail of HIGH ones almost entirely in Go
# stdlib and build tooling that our server never invokes.
#
# Patching individual CVEs would be a treadmill. The root-cause fix is to stop shipping the build
# environment at all: build in the full image, RUN in `node:22-slim`. That deletes the whole class of
# findings (they are not present to be found), shrinks the image substantially — faster Cloud Run cold
# starts and less Artifact Registry storage, which the cost-cut campaign cares about — and reduces the
# real attack surface, because a compiler that is not in the image cannot be used by an attacker.
#
# node_modules is COPIED from the builder rather than reinstalled. `node:22-slim` has no build
# toolchain, so `npm ci` there would fail on the native modules (ssh2, cpu-features) that node-gyp
# compiles. Both stages are Debian bookworm with the same glibc, so the binaries built in the builder
# run correctly in the runtime stage.

# ---------- Stage 1: build ----------
# Pin the same Node 22 security release as CI: its bundled undici 6.29.1 fixes
# global fetch's GHSA-xjj6-f33q-929c independently of the npm undici dependency.
FROM node:22.23.4 AS builder

WORKDIR /app

COPY package*.json ./

# P-BRE.13 — `npm ci` (not `npm install`) for a reproducible, lockfile-exact install:
# installs strictly from package-lock.json and fails fast if the lock is out of sync.
RUN npm ci

COPY . .

# SECURITY Phase 4 — cross-origin preview origin, baked into the client bundle at build time (Vite
# reads import.meta.env.VITE_PREVIEW_ORIGIN). Default EMPTY = today's exact same-origin preview
# behaviour (zero change). Set via the Cloud Build substitution _VITE_PREVIEW_ORIGIN once the preview
# subdomain (mitrify.xyz) is live — see preview-host/README.md. Passed through as a build ARG.
ARG VITE_PREVIEW_ORIGIN=""
ENV VITE_PREVIEW_ORIGIN=$VITE_PREVIEW_ORIGIN

RUN npm run build

# Compress the web assets ONCE at maximum level so the server streams ready-made .br/.gz files
# (scripts/precompress.mjs). Here and not in `npm run build`, because Capacitor copies dist/ into the
# phone apps, which load from local disk and would only grow.
RUN node scripts/precompress.mjs dist

# Drop the build/test toolchain from node_modules NOW, so the runtime stage copies production
# dependencies only.
#
# WHY (evidence, 2026-08-04): the first Trivy scan of the slim image reported 46 HIGH findings in Go
# binaries at `node_modules/{vite,vite-node,vitest}/node_modules/@esbuild/linux-x64/bin/esbuild` —
# three copies of the esbuild Go binary belonging to the TEST runner, shipped to production and
# scanned there, in a container that never runs a test. Vitest is not a production dependency; the
# only reason those CVEs were ours to answer for is that we copied the whole install.
#
# `npm prune` rather than a second `npm ci --omit=dev`: prune edits the existing tree in place, so the
# native modules node-gyp already compiled (ssh2, cpu-features) are kept as-is. A fresh install would
# have to rebuild them, and the slim runtime has no compiler.
#
# ⚠️ THIS IS ONLY SAFE BECAUSE EVERY RUNTIME IMPORT IS A REAL `dependency`. `typescript` was found in
# devDependencies while `src/server/AppMakerLab/**` imports it at runtime for AST analysis and
# patching — pruning with it misclassified would have produced an image that BUILDS, passes every
# test, and then crash-loops on Cloud Run for every user. It is now a dependency. Before moving any
# package into devDependencies, check whether the server bundle requires it; the CI boot smoke test
# below is the backstop that turns that class of mistake into a red check instead of an outage.
RUN npm prune --omit=dev

# ---------- Stage 2: runtime ----------
FROM node:22.23.4-slim AS runtime

# OS SECURITY UPDATES ARE INSTALLED AT BUILD TIME (2026-10-08, Q-750).
# The nightly image scan went red on 2026-10-05 and stayed red: `node:22-slim` (Debian 12) still shipped
# perl-base 5.36.0-7+deb12u3 with three CRITICAL CVEs (CVE-2026-13221, CVE-2026-42496, CVE-2026-8376) that
# Debian had already fixed in deb12u4. The image carried whatever the base tag carried, so a CVE Debian had
# patched stayed in production until Docker Hub republished the tag. This upgrades the OS packages to
# Debian's current security fixes on every build. Node itself is not an apt package here (it lives in
# /usr/local), so this never changes the Node version. Runs as root, before `USER node` below.
RUN apt-get update \
 && apt-get upgrade -y --no-install-recommends \
 && apt-get clean \
 && rm -rf /var/lib/apt/lists/*

# THE NPM THE BASE IMAGE BUNDLES IS REPLACED TOO (2026-12-04). The nightly scan went red on 2026-12-03 on
# /usr/local/lib/node_modules/npm: `node:22`'s npm 10.9.x carries cross-spawn 7.0.6 (CRITICAL) and brace-expansion 2.0.2
# (HIGH). Same class as the Debian packages above: a fixed CVE the base tag keeps. npm 11 bundles no cross-spawn at all.
# `npm start` (CMD) is the only use of npm at runtime. Pinned; SHIPPED_NPM_VERSION in src/lib/backendDeployConfig.ts
# is the same version (tests/anImageCarriesDebiansSecurityFixes.test.ts checks they agree).
RUN npm install -g npm@11.21.3 \
 && npm cache clean --force \
 && rm -rf /root/.npm

WORKDIR /app

ENV NODE_ENV=production

# Exactly what the server needs at runtime and nothing else:
#   package.json  — `npm start` reads it (`node dist/server.cjs`)
#   node_modules  — the server bundle is built with esbuild `--packages=external`, so real modules
#                   must be present; copied WITH their compiled native binaries (see header)
#   dist/         — the server bundle plus every static asset Vite emitted (client build, monaco, …)
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
# Reviewed CC0 derivative and license: private server files, loaded only for a requested bird.
COPY --from=builder /app/assets/game-models ./assets/game-models

ENV PORT=8080

# THE SERVER DOES NOT RUN AS ROOT (queue row Q-618, forensic audit 2026-10-04; admin 2026-10-06 "ok banao").
# `node:22-slim` ships an unprivileged `node` user (uid 1000, HOME=/home/node). Everything copied above stays
# owned by root, so the running server can READ its code and assets but cannot rewrite them: a remote-code
# bug can no longer replace dist/server.cjs or a module in node_modules for the next request.
#
# What the server writes, audited 2026-10-06 (every fs/child_process site in server.ts + src/server):
#   - os.tmpdir() (zip uploads, preview bundles, materialised workspaces) — /tmp is writable by `node`.
#   - npm's own logs under $HOME/.npm — /home/node belongs to `node`.
#   - /app/job_storage (LocalFileJobStore) — a dev-only store; its boot mkdir is caught and no production
#     route writes a job file, so a refused mkdir changes nothing.
#   - The local-actuator fallback (only when no E2B key and no Docker) writes under WORKSPACES_ROOT, which
#     defaulted to /workspaces — a directory only root can create. It now points into /tmp, so that
#     fallback keeps working as `node`. A Cloud Run value for WORKSPACES_ROOT still wins.
ENV WORKSPACES_ROOT=/tmp/workspaces

USER node

EXPOSE 8080

CMD ["npm","start"]
