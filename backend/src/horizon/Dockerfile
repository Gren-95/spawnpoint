# Runs Horizon, a Minecraft server written in Rust (https://github.com/horizon-rust/horizon).
# Its installer only accepts releases signed by the Horizon project. No Minecraft files are included.
FROM debian:trixie-slim AS server
RUN apt-get update -qq \
    && apt-get install -y -qq --no-install-recommends ca-certificates curl openssl \
    && rm -rf /var/lib/apt/lists/*
RUN curl -fsSL --proto =https -o /tmp/install.sh https://dl.playhorizon.dev/install/install.sh \
    && sh /tmp/install.sh --dir /opt/horizon --bin /usr/local/bin \
    && rm /tmp/install.sh
COPY start.sh /usr/local/bin/start-horizon
WORKDIR /data
USER 1000:1000
CMD ["sh", "/usr/local/bin/start-horizon"]

# Used once by scripts/setupHorizon.ts: Horizon's launcher, which downloads Minecraft for an account that owns it.
FROM server AS setup
USER root
ARG LAUNCHER_URL
ARG LAUNCHER_SHA256
RUN apt-get update -qq \
    && apt-get install -y -qq --no-install-recommends libxcb1 libxkbcommon0 libxkbcommon-x11-0 \
    && rm -rf /var/lib/apt/lists/*
RUN curl -fsSL --proto =https -o /tmp/launcher.tar.gz "$LAUNCHER_URL" \
    && echo "$LAUNCHER_SHA256  /tmp/launcher.tar.gz" | sha256sum -c - \
    && tar -xzf /tmp/launcher.tar.gz -C /usr/local/bin horizon-launcher \
    && rm /tmp/launcher.tar.gz \
    && horizon-launcher install "$(basename "$(readlink -f /opt/horizon/current)")"
COPY setup.sh /usr/local/bin/setup-horizon
CMD ["sh", "/usr/local/bin/setup-horizon"]

# Used once by scripts/horizon-prepare.mjs, which needs Java.
FROM eclipse-temurin:25-jre AS prepare
COPY --from=server /opt/horizon /opt/horizon
ENTRYPOINT ["/opt/horizon/current/horizon-prepare"]
